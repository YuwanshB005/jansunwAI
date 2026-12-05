import { beforeEach, describe, expect, test } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import LoginForm from "../components/login";
import ChangePassword from "../components/ChangePassword";
import GrievanceForm from "../components/GrievanceForm";
import SignupForm from "../components/SignUp";
import Navbar from "../components/Navbar";
import Chatbot from "../components/Chatbot";
import { mockFetch } from "./fetch";

function renderAt(path, routes) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        {routes}
        <Route path="/homepage" element={<p>Home page</p>} />
        <Route path="/login" element={<p>Login page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function logIn(password) {
  const user = userEvent.setup();
  await user.type(screen.getByPlaceholderText("Enter your details"), "citizen@example.test");
  await user.type(screen.getByPlaceholderText("Enter your password"), password);
  await user.click(screen.getByRole("button", { name: /login/i }));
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
    expect(await screen.findByText(message)).toBeInTheDocument();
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
    await userEvent.setup().click(screen.getByRole("button", { name: /register/i }));
    expect(await screen.findByText("Password must be at least 8 characters.")).toBeInTheDocument();
  });
});

describe("change password", () => {
  async function fill(current, next, confirm) {
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Current Password"), current);
    await user.type(screen.getByLabelText("New Password"), next);
    await user.type(screen.getByLabelText("Confirm Password"), confirm);
    await user.click(screen.getByRole("button", { name: /change password/i }));
  }

  test("checks the confirmation before calling the server", async () => {
    const calls = mockFetch({});
    renderAt("/", <Route path="/" element={<ChangePassword />} />);
    await fill("old password", "new password 1", "new password 2");
    expect(screen.getByRole("alert")).toHaveTextContent("Passwords do not match!");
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
    const alert = window.alert = (() => { const fn = (...args) => fn.calls.push(args); fn.calls = []; return fn; })();
    renderAt("/", <Route path="/" element={<ChangePassword />} />);
    await fill("old password", "new password 1", "new password 1");
    await waitFor(() => expect(alert.calls).toHaveLength(1));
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
    await user.type(screen.getByPlaceholderText("Describe your issue..."), "Parcel not delivered");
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

describe("public navbar", () => {
  test("offers Login to visitors without a session", async () => {
    const calls = mockFetch({ "GET /api/local/user/username": [401, { message: "Please log in again." }] });
    renderAt("/", <Route path="/" element={<Navbar />} />);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(screen.getByRole("button", { name: "Login" })).toBeInTheDocument();
  });

  test("shows a logged-in citizen their dashboard instead of Login", async () => {
    mockFetch({ "GET /api/local/user/username": [200, { name: "Citizen", email: "citizen@example.test" }] });
    renderAt("/", <Route path="/" element={<Navbar />} />);
    await userEvent.setup().click(await screen.findByRole("button", { name: "My Dashboard" }));
    expect(await screen.findByText("Home page")).toBeInTheDocument();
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
    render(<Chatbot />);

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
    const { unmount } = render(<Chatbot />);
    await ask(user, "How do I file?");
    await screen.findByText("File it online.");
    unmount();

    render(<Chatbot />);
    expect(screen.getByText("How do I file?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "New conversation" }));
    expect(screen.queryByText("How do I file?")).not.toBeInTheDocument();
  });

  test("puts the question back when the server refuses it", async () => {
    mockFetch({ "POST /api/ai/chat": [429, { message: "Too many AI requests. Try again later." }] });
    const user = userEvent.setup();
    render(<Chatbot />);
    await ask(user, "Hello");
    expect(await screen.findByText("Too many AI requests. Try again later.")).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveValue("Hello");
    expect(sessionStorage.getItem("jansunwai-chat")).toBe("[]");
  });
});
