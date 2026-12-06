import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, test } from "vitest";
import LandingPage from "../pages/LandingPage";
import { SessionContext } from "../app/session";
import { mockFetch } from "./fetch";

const session = (user) => ({ user, refresh: async () => {}, signOut: async () => {} });
const renderHome = (user) => render(
  <SessionContext.Provider value={session(user)}><MemoryRouter><LandingPage /></MemoryRouter></SessionContext.Provider>,
);

describe("home page preview", () => {
  test("logged out, the preview is clearly labelled as an example", () => {
    mockFetch({});
    renderHome(null);
    expect(screen.getByText("Example account")).toBeInTheDocument();
    expect(screen.getAllByText("Example").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText("Your grievances")).not.toBeInTheDocument();
  });

  test("logged in, it shows the citizen's real counts, latest grievance and unread messages", async () => {
    mockFetch({
      "GET /api/local/grievance": [200, [
        { grievanceCode: "GRV-9-NEW", department: "Telecommunications", category: "Billing", subcategory: "Wrong charges", currentStatus: "Investigation" },
        { grievanceCode: "GRV-8-OLD", department: "Posts", category: "Delivery", subcategory: "Not delivered", currentStatus: "Resolution Provided" },
      ]],
      "GET /api/local/grievance/conversation/citizen/unread": [200, { "GRV-9-NEW": 2 }],
    });
    renderHome({ name: "Kavya Menon", email: "kavya@example.test" });
    expect(await screen.findByRole("link", { name: "GRV-9-NEW" })).toHaveAttribute("href", "/account/grievances/GRV-9-NEW");
    expect(screen.getByText("Your grievances")).toBeInTheDocument();
    expect(screen.getByText("Telecommunications › Billing › Wrong charges")).toBeInTheDocument();
    expect(screen.getByText("2 new messages")).toBeInTheDocument();
    const figures = screen.getAllByText(/^(filed|open|closed)$/).map((label) => label.previousSibling.textContent);
    expect(figures).toEqual(["2", "1", "1"]);
    expect(screen.queryByText("Example account")).not.toBeInTheDocument();
  });

  test("logged in with no grievances, it invites the citizen to file one", async () => {
    mockFetch({ "GET /api/local/grievance": [200, []], "GET /api/local/grievance/conversation/citizen/unread": [200, {}] });
    renderHome({ name: "Kavya Menon", email: "kavya@example.test" });
    expect(await screen.findByText("No grievances yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "File your first grievance" })).toHaveAttribute("href", "/file");
  });
});
