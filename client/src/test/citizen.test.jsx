import { beforeEach, describe, expect, test } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import LoginForm from "../components/login";
import ChangePassword from "../components/ChangePassword";
import GrievanceForm from "../components/GrievanceForm";
import SignupForm from "../components/SignUp";
import Sidebar from "../app/Sidebar";
import AppShell from "../app/AppShell";
import { SessionContext } from "../app/session";
import Chatbot from "../components/Chatbot";
import { mockFetch } from "./fetch";

function renderAt(path, routes) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        {routes}
        <Route path="/account" element={<p>Home page</p>} />
        <Route path="/login" element={<p>Login page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function logIn(password) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Email address"), "citizen@example.test");
  await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Log in" }));
}

describe("citizen login", () => {
  test.each([
    [401, "Invalid password"],
    [404, "User not found"],
    [429, "Too many failed attempts. Try again in 15 minutes."],
  ])("shows the server's message for a %i", async (status, message) => {
    mockFetch({ "POST /api/local/user/login": [status, { message }] });
    renderAt("/login", <Route path="/login" element={<LoginForm />} />);
    await logIn("secret");
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
  });

  test("a successful login goes to the home page without touching cookies", async () => {
    const calls = mockFetch({ "POST /api/local/user/login": [200, { user: { name: "A" } }] });
    renderAt("/sign-in", <Route path="/sign-in" element={<LoginForm />} />);
    await logIn("correct horse");
    expect(await screen.findByText("Home page")).toBeInTheDocument();
    expect(calls[0].init.credentials).toBe("include");
    expect(document.cookie).toBe("");
  });

  test("has no dead Forgot Password links", () => {
    renderAt("/login", <Route path="/login" element={<LoginForm />} />);
    expect(screen.queryByText(/forgot/i)).not.toBeInTheDocument();
  });
});

describe("sign-up", () => {
  test("shows the server's validation message", async () => {
    mockFetch({ "POST /api/local/user/signup": [422, { message: "Password must be at least 8 characters." }] });
    const { container } = renderAt("/signup", <Route path="/signup" element={<SignupForm />} />);
    container.querySelector("form").noValidate = true;
    await userEvent.setup().click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Password must be at least 8 characters.")).toBeInTheDocument();
  });
});

describe("change password", () => {
  async function fill(current, next, confirm) {
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Current password"), current);
    await user.type(screen.getByLabelText("New password"), next);
    await user.type(screen.getByLabelText("Confirm new password"), confirm);
    await user.click(screen.getByRole("button", { name: /change password/i }));
  }

  test("checks the confirmation before calling the server", async () => {
    const calls = mockFetch({});
    renderAt("/", <Route path="/" element={<ChangePassword />} />);
    await fill("old password", "new password 1", "new password 2");
    expect(screen.getByRole("alert")).toHaveTextContent("The new passwords do not match.");
    expect(calls).toHaveLength(0);
  });

  test("shows the server's error, e.g. a wrong current password", async () => {
    mockFetch({ "PUT /api/local/user/password": [401, { message: "Your current password is incorrect." }] });
    renderAt("/", <Route path="/" element={<ChangePassword />} />);
    await fill("wrong", "new password 1", "new password 1");
    expect(await screen.findByRole("alert")).toHaveTextContent("Your current password is incorrect.");
  });

  test("sends the current and new password", async () => {
    const calls = mockFetch({ "PUT /api/local/user/password": [200, { message: "ok" }] });
    renderAt("/", <Route path="/" element={<ChangePassword />} />);
    await fill("old password", "new password 1", "new password 1");
    expect(await screen.findByRole("status")).toHaveTextContent("Password changed.");
    expect(screen.getByLabelText("Current password")).toHaveValue("");
    expect(JSON.parse(calls[0].init.body)).toEqual({ currentPassword: "old password", newPassword: "new password 1" });
  });
});

describe("grievance form", () => {
  const departments = [{
    key: "posts",
    name: "Posts",
    categories: { Delivery: ["Not delivered", "Delayed delivery"], "Money order": ["Not paid"] },
  }];

  test("offers the department's categories, uploads the PDF, then files the grievance", async () => {
    const calls = mockFetch({
      "GET /api/local/user/username": [200, { name: "Citizen", email: "citizen@example.test" }],
      "GET /api/local/departments": [200, departments],
      "POST /api/local/upload": [201, { filename: "abc-letter.pdf" }],
      "POST /api/local/grievance": [201, { grievanceCode: "GRV-1" }],
    });
    const user = userEvent.setup();
    renderAt("/grievance-form/Posts", <Route path="/grievance-form/:department" element={<GrievanceForm />} />);

    expect(await screen.findByText(/Filing as/)).toHaveTextContent("Filing as Citizen (citizen@example.test).");
    const [categorySelect, subcategorySelect] = screen.getAllByRole("combobox");
    await waitFor(() => expect(screen.getByRole("option", { name: "Delivery" })).toBeInTheDocument());
    await user.selectOptions(categorySelect, "Delivery");
    expect(screen.getByRole("option", { name: "Delayed delivery" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Not paid" })).not.toBeInTheDocument();
    await user.selectOptions(subcategorySelect, "Not delivered");
    await user.type(screen.getByLabelText("Describe what happened"), "Parcel not delivered");
    const pdf = new File(["%PDF-1.4"], "letter.pdf", { type: "application/pdf" });
    await user.upload(document.querySelector('input[type="file"]'), pdf);
    await user.click(screen.getByRole("button", { name: /submit grievance/i }));

    await waitFor(() => expect(calls.map((c) => c.key)).toContain("POST /api/local/grievance"));
    const order = calls.map((c) => c.key).filter((key) => key.startsWith("POST"));
    expect(order).toEqual(["POST /api/local/upload", "POST /api/local/grievance"]);
    expect(JSON.parse(calls.find((c) => c.key === "POST /api/local/grievance").init.body)).toEqual({
      department: "Posts", category: "Delivery", subcategory: "Not delivered",
      description: "Parcel not delivered", remarks: "", fileName: "abc-letter.pdf",
    });
    expect(await screen.findByRole("heading", { name: "Grievance filed" })).toBeInTheDocument();
    expect(screen.getByText("GRV-1")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Track this grievance" })).toHaveAttribute("href", "/track?code=GRV-1");
  });

  test("sends visitors who are not logged in to the login page", async () => {
    mockFetch({
      "GET /api/local/user/username": [401, { message: "Please log in again." }],
      "GET /api/local/departments": [200, departments],
    });
    renderAt("/grievance-form/Posts", <Route path="/grievance-form/:department" element={<GrievanceForm />} />);
    expect(await screen.findByText("Login page")).toBeInTheDocument();
  });

  test("cannot be submitted until the login check has finished", () => {
    mockFetch({
      "GET /api/local/user/username": () => new Promise(() => {}),
      "GET /api/local/departments": [200, departments],
    });
    renderAt("/grievance-form/Posts", <Route path="/grievance-form/:department" element={<GrievanceForm />} />);
    expect(screen.getByRole("button", { name: /submit grievance/i })).toBeDisabled();
  });
});

describe("app shell", () => {
  const session = (user) => ({ user, refresh: async () => {}, signOut: async () => {} });

  test("offers Log in and Sign up to visitors without a session", () => {
    render(
      <SessionContext.Provider value={session(null)}>
        <MemoryRouter><Sidebar onSearch={() => {}} onSignOut={() => {}} /></MemoryRouter>
      </SessionContext.Provider>,
    );
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: "Sign up" })).toHaveAttribute("href", "/signup");
    expect(screen.queryByRole("link", { name: "My grievances" })).not.toBeInTheDocument();
    expect(screen.getByText(/demonstration project, not an official government service/)).toBeInTheDocument();
  });

  test("shows a logged-in citizen their account pages and a sign-out button", async () => {
    const signOut = [];
    render(
      <SessionContext.Provider value={session({ name: "Kavya Menon", email: "kavya@example.test" })}>
        <MemoryRouter><Sidebar onSearch={() => {}} onSignOut={() => signOut.push(true)} /></MemoryRouter>
      </SessionContext.Provider>,
    );
    expect(screen.getByRole("link", { name: "My grievances" })).toHaveAttribute("href", "/account");
    expect(screen.getByText("Kavya Menon")).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Sign out" }));
    expect(signOut).toHaveLength(1);
  });

  test("Ctrl+K opens search, which jumps to a department's form", async () => {
    const user = userEvent.setup();
    render(
      <SessionContext.Provider value={session(null)}>
        <MemoryRouter initialEntries={["/"]}>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<p>Home</p>} />
              <Route path="file/:department" element={<p>Housing form</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </SessionContext.Provider>,
    );
    await user.keyboard("{Control>}k{/Control}");
    await user.type(screen.getByRole("combobox", { name: /search pages/i }), "water");
    expect(screen.getByRole("option", { name: /File with Housing and Urban Affairs/ })).toBeInTheDocument();
    await user.keyboard("{Enter}");
    expect(await screen.findByText("Housing form")).toBeInTheDocument();
  });

  test("search offers to track a registration number", async () => {
    const user = userEvent.setup();
    render(
      <SessionContext.Provider value={session(null)}>
        <MemoryRouter initialEntries={["/"]}>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<p>Home</p>} />
              <Route path="track" element={<p>Tracking page</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </SessionContext.Provider>,
    );
    await user.click(screen.getByRole("button", { name: /search or jump to/i }));
    await user.type(screen.getByRole("combobox", { name: /search pages/i }), "grv-123");
    await user.click(screen.getByRole("option", { name: /Track GRV-123/ }));
    expect(await screen.findByText("Tracking page")).toBeInTheDocument();
  });
});

describe("chatbot", () => {
  beforeEach(() => sessionStorage.clear());

  async function ask(user, text) {
    await user.type(screen.getByRole("textbox"), text);
    await user.click(screen.getByRole("button", { name: /get help|send/i }));
  }

  test("keeps the conversation and sends earlier turns with each follow-up", async () => {
    const calls = mockFetch({
      "POST /api/ai/chat": (init) => [200, { answer: `Answer to: ${JSON.parse(init.body).question}` }],
    });
    const user = userEvent.setup();
    render(<MemoryRouter><Chatbot /></MemoryRouter>);

    await ask(user, "My passport is delayed");
    expect(await screen.findByText("Answer to: My passport is delayed")).toBeInTheDocument();
    await ask(user, "How long does it take?");
    expect(await screen.findByText("Answer to: How long does it take?")).toBeInTheDocument();

    // Both questions and both answers stay on screen.
    expect(screen.getByText("My passport is delayed")).toBeInTheDocument();
    expect(screen.getByText("How long does it take?")).toBeInTheDocument();
    expect(JSON.parse(calls[0].init.body)).toEqual({ question: "My passport is delayed", history: [] });
    expect(JSON.parse(calls[1].init.body)).toEqual({
      question: "How long does it take?",
      history: [
        { role: "user", text: "My passport is delayed" },
        { role: "assistant", text: "Answer to: My passport is delayed" },
      ],
    });
  });

  test("survives leaving the chatbot page, and New conversation starts over", async () => {
    mockFetch({ "POST /api/ai/chat": [200, { answer: "File it online." }] });
    const user = userEvent.setup();
    const { unmount } = render(<MemoryRouter><Chatbot /></MemoryRouter>);
    await ask(user, "How do I file?");
    await screen.findByText("File it online.");
    unmount();

    render(<MemoryRouter><Chatbot /></MemoryRouter>);
    expect(screen.getByText("How do I file?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "New conversation" }));
    expect(screen.queryByText("How do I file?")).not.toBeInTheDocument();
  });

  test("puts the question back when the server refuses it", async () => {
    mockFetch({ "POST /api/ai/chat": [429, { message: "Too many AI requests. Try again later." }] });
    const user = userEvent.setup();
    render(<MemoryRouter><Chatbot /></MemoryRouter>);
    await ask(user, "Hello");
    expect(await screen.findByText("Too many AI requests. Try again later.")).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveValue("Hello");
    expect(sessionStorage.getItem("jansunwai-chat")).toBe("[]");
  });
});
