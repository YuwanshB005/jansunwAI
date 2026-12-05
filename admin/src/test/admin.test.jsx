import { describe, expect, test, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import App from "../App";
import GrievanceDetail from "../pages/GrievanceDetail";
import Quotes from "../pages/Quotes";
import Login from "../components/login";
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
    expect(await screen.findByRole("heading", { name: "Admin Login" })).toBeInTheDocument();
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
    const alert = vi.spyOn(window, "alert").mockImplementation(() => {});
    const user = userEvent.setup();
    render(<MemoryRouter><Login /></MemoryRouter>);
    await user.type(screen.getByPlaceholderText("Enter your email"), "asha@example.test");
    await user.type(screen.getByPlaceholderText("Enter your password"), "a long password");
    await user.selectOptions(screen.getByRole("combobox"), "health_welfare");
    await user.click(screen.getByRole("button", { name: "Login" }));
    await waitFor(() => expect(alert).toHaveBeenCalledWith("This account reviews Posts only."));
  });
});

describe("grievance detail", () => {
  function openDetail(routes) {
    const calls = mockFetch({ "GET /api/local/grievance/grievanceCode/GRV-1-ABCD": [200, grievance], ...routes });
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
    expect(await screen.findByText(/12 grievances · 7 pending · 5 closed · resolved in 4.5 days on average/)).toBeInTheDocument();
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
