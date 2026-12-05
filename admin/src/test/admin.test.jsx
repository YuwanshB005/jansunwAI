import { describe, expect, test, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import App from "../App";
import GrievanceDetail from "../pages/GrievanceDetail";
import Quotes from "../pages/Quotes";
import Login from "../components/login";
import AskAI from "../pages/AskAI";
import { mockFetch } from "./fetch";

const officer = { name: "Asha Rao", email: "asha@example.test", department: "posts", departmentName: "Posts", canManageStaff: false };
const grievance = {
  grievanceCode: "GRV-1-ABCD", complainantName: "Ravi", complainantEmail: "ravi@example.test", department: "Posts",
  category: "Delivery", subcategory: "Not delivered", description: "Parcel not delivered", currentStatus: "Under Review",
  aiResolved: false, isSpam: true, spamReasons: ["Promotional wording"], createdAt: "2026-12-01T10:00:00Z",
  statusHistory: [{ status: "Complaint Filed", byName: "Ravi", at: "2026-12-01T10:00:00Z" }],
};

function openApp(path) {
  window.history.pushState({}, "", path);
  return render(<App />);
}

describe("admin access", () => {
  test("dashboard pages send visitors without a staff session to the login page", async () => {
    mockFetch({ "GET /api/local/staff/me": [401, { message: "Staff login required." }] });
    openApp("/clients");
    expect(await screen.findByRole("heading", { name: "Officer login" })).toBeInTheDocument();
  });

  test("the header shows the logged-in officer and only admins see Staff and Messages", async () => {
    mockFetch({
      "GET /api/local/staff/me": [200, officer],
      "GET /api/local/grievance/allGrievances": [200, [grievance]],
    });
    openApp("/clients");
    const header = await screen.findByRole("banner");
    expect(within(header).getByText("Posts")).toBeInTheDocument();
    expect(within(header).getByText("Asha Rao")).toBeInTheDocument();
    expect(within(header).getByText("asha@example.test")).toBeInTheDocument();
    expect(screen.queryByText("Department of Agriculture")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /staff/i })).not.toBeInTheDocument();
    expect(await screen.findByText("Possible spam", { selector: "span" })).toBeInTheDocument();
  });

  test("all-department administrators see the Staff and Messages links", async () => {
    mockFetch({
      "GET /api/local/staff/me": [200, { ...officer, canManageStaff: true }],
      "GET /api/local/grievance/allGrievances": [200, []],
    });
    openApp("/clients");
    expect(await screen.findByRole("link", { name: /staff/i })).toHaveAttribute("href", "/staff");
    expect(screen.getByRole("link", { name: /messages/i })).toHaveAttribute("href", "/messages");
  });

  test("login shows the server's message, e.g. for the wrong department", async () => {
    mockFetch({ "POST /api/local/staff/login": [403, { message: "This account reviews Posts only." }] });
    const user = userEvent.setup();
    render(<MemoryRouter><Login /></MemoryRouter>);
    await user.type(screen.getByLabelText("Email address"), "asha@example.test");
    await user.type(screen.getByLabelText("Password"), "a long password");
    await user.selectOptions(screen.getByLabelText("Department"), "health_welfare");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This account reviews Posts only.");
  });
});

describe("grievance detail", () => {
  function openDetail(routes) {
    const calls = mockFetch({
      "GET /api/local/grievance/grievanceCode/GRV-1-ABCD": [200, grievance],
      "POST /api/analyzer/grievance/GRV-1-ABCD/summary": [200, { summary: null, skipped: "spam" }],
      ...routes,
    });
    render(
      <MemoryRouter initialEntries={["/grievance/GRV-1-ABCD"]}>
        <Routes>
          <Route path="/grievance/:grievanceCode" element={<GrievanceDetail />} />
          <Route path="/clients" element={<p>Grievance list</p>} />
        </Routes>
      </MemoryRouter>,
    );
    return calls;
  }

  test("shows the spam flag, category and status history", async () => {
    openDetail({});
    expect(await screen.findByText(/Possible spam:/)).toBeInTheDocument();
    expect(screen.getByText(/Delivery › Not delivered/)).toBeInTheDocument();
    expect(screen.getByText("Complaint Filed", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("No document uploaded")).toBeInTheDocument();
  });

  test("Rejected asks for confirmation and sends the new status", async () => {
    const calls = openDetail({
      "PUT /api/local/grievance/grievanceCode/GRV-1-ABCD": (init) => [200, { ...grievance, ...JSON.parse(init.body) }],
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await userEvent.setup().click(await screen.findByRole("button", { name: "Rejected" }));
    await waitFor(() => expect(calls.some((c) => c.init.method === "PUT")).toBe(true));
    expect(JSON.parse(calls.find((c) => c.init.method === "PUT").init.body)).toEqual({ currentStatus: "Rejected" });
    expect(window.confirm).toHaveBeenCalled();
  });

  test("the AI checkbox toggles only the AI flag", async () => {
    const calls = openDetail({
      "PUT /api/local/grievance/grievanceCode/GRV-1-ABCD": (init) => [200, { ...grievance, ...JSON.parse(init.body) }],
    });
    const checkbox = await screen.findByRole("checkbox");
    await userEvent.setup().click(checkbox);
    await waitFor(() => expect(checkbox).toBeChecked());
    expect(JSON.parse(calls.find((c) => c.init.method === "PUT").init.body)).toEqual({ aiResolved: true });
    expect(screen.queryByText("Grievance list")).not.toBeInTheDocument();
  });
});

describe("AI summary and grievance chat", () => {
  function openDetail(data, routes) {
    const calls = mockFetch({ "GET /api/local/grievance/grievanceCode/GRV-1-ABCD": [200, data], ...routes });
    render(
      <MemoryRouter initialEntries={["/grievance/GRV-1-ABCD"]}>
        <Routes><Route path="/grievance/:grievanceCode" element={<GrievanceDetail />} /></Routes>
      </MemoryRouter>,
    );
    return calls;
  }
  const genuine = { ...grievance, isSpam: false, spamReasons: [] };

  test("a stored summary is shown without asking the AI again", async () => {
    const calls = openDetail({ ...genuine, aiSummary: "Parcel booked on 1 Dec was never delivered." }, {});
    const summary = await screen.findByRole("region", { name: "AI summary" });
    expect(within(summary).getByText("Parcel booked on 1 Dec was never delivered.")).toBeInTheDocument();
    expect(calls.some((c) => c.key.includes("/summary"))).toBe(false);
  });

  test("a genuine grievance without a summary gets one", async () => {
    openDetail(genuine, {
      "POST /api/analyzer/grievance/GRV-1-ABCD/summary": [200, { summary: "Citizen's parcel was not delivered." }],
    });
    expect(await screen.findByText("Citizen's parcel was not delivered.")).toBeInTheDocument();
  });

  test("possible spam is summarised only when the officer asks", async () => {
    const calls = openDetail(grievance, {
      "POST /api/analyzer/grievance/GRV-1-ABCD/summary": (init) => [200, JSON.parse(init.body).includeSpam
        ? { summary: "Promotional message, no grievance." } : { summary: null, skipped: "spam" }],
    });
    await userEvent.setup().click(await screen.findByRole("button", { name: "Summarise anyway" }));
    expect(await screen.findByText("Promotional message, no grievance.")).toBeInTheDocument();
    expect(calls.filter((c) => c.key.includes("/summary")).map((c) => JSON.parse(c.init.body))).toEqual([{}, { includeSpam: true }]);
  });

  test("the grievance chat keeps the conversation and sends it with follow-ups", async () => {
    const calls = openDetail({ ...genuine, aiSummary: "Summary." }, {
      "POST /api/analyzer/grievance/GRV-1-ABCD/chat": (init) => [200, { answer: `Answer to: ${JSON.parse(init.body).question}` }],
    });
    const user = userEvent.setup();
    const box = await screen.findByRole("textbox", { name: "Question for the AI assistant" });
    await user.type(box, "What was lost?{Enter}");
    expect(await screen.findByText("Answer to: What was lost?")).toBeInTheDocument();
    await user.type(box, "When?{Enter}");
    expect(await screen.findByText("Answer to: When?")).toBeInTheDocument();
    expect(screen.getByText("What was lost?")).toBeInTheDocument();
    const chats = calls.filter((c) => c.key.endsWith("/chat")).map((c) => JSON.parse(c.init.body));
    expect(chats[1]).toEqual({
      question: "When?",
      history: [{ role: "user", text: "What was lost?" }, { role: "assistant", text: "Answer to: What was lost?" }],
    });
  });
});

describe("Ask AI", () => {
  test("is in the sidebar for every officer", async () => {
    mockFetch({
      "GET /api/local/staff/me": [200, officer],
      "GET /api/local/grievance/allGrievances": [200, []],
    });
    openApp("/clients");
    expect(await screen.findByRole("link", { name: /ask ai/i })).toHaveAttribute("href", "/ask-ai");
  });

  test("answers questions about the department and shows server errors", async () => {
    mockFetch({
      "POST /api/analyzer/department/chat": (init) => (JSON.parse(init.body).question === "Too many"
        ? [429, { message: "You have reached the AI assistant limit." }]
        : [200, { answer: "GRV-1-ABCD is the oldest pending grievance." }]),
    });
    const user = userEvent.setup();
    render(<AskAI />);
    const box = screen.getByRole("textbox", { name: "Question for the AI assistant" });
    await user.type(box, "Which is oldest?");
    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("GRV-1-ABCD is the oldest pending grievance.")).toBeInTheDocument();
    await user.type(box, "Too many{Enter}");
    expect(await screen.findByText("You have reached the AI assistant limit.")).toBeInTheDocument();
    expect(box).toHaveValue("Too many");
    await user.click(screen.getByRole("button", { name: "New conversation" }));
    expect(screen.queryByText("Which is oldest?")).not.toBeInTheDocument();
  });
});

describe("insights", () => {
  test("show the department's real numbers", async () => {
    mockFetch({
      "GET /api/local/grievance/stats": [200, {
        total: 12, pending: 7, closed: 5, spamFlagged: 2, averageResolutionDays: 4.5,
        byStatus: [{ name: "Under Review", value: 7 }], byCategory: [{ name: "Delivery", value: 12 }],
        monthly: [{ name: "Dec", value: 12 }], resolutionTime: [{ name: "3–7 days", value: 5 }],
      }],
    });
    render(<Quotes />);
    const figures = await screen.findAllByRole("definition");
    expect(figures.map((figure) => figure.textContent)).toEqual(["12", "7", "5", "4.5"]);
    expect(screen.getByText("Average days to resolve")).toBeInTheDocument();
  });

  test("say so when there are no grievances yet", async () => {
    mockFetch({
      "GET /api/local/grievance/stats": [200, {
        total: 0, pending: 0, closed: 0, spamFlagged: 0, averageResolutionDays: null,
        byStatus: [], byCategory: [], monthly: [], resolutionTime: [{ name: "0–2 days", value: 0 }],
      }],
    });
    render(<Quotes />);
    expect(await screen.findAllByText("No grievances yet.")).toHaveLength(2);
    expect(screen.getByText("No resolved grievances yet.")).toBeInTheDocument();
  });
});
