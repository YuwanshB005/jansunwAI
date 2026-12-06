import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { test, expect } from "vitest";
import SimilarCases from "../components/SimilarCases";
import { mockFetch } from "./fetch";

test("officers can open a related case and read how it was resolved", async () => {
  mockFetch({
    "GET /api/local/grievance/conversation/staff/G/similar": [200, [
      { grievanceCode: "OLD", currentStatus: "Resolution Provided", steps: ["Check the receipt"] },
    ]],
  });
  render(<MemoryRouter><SimilarCases code="G" /></MemoryRouter>);
  expect(await screen.findByRole("link", { name: "OLD" })).toHaveAttribute("href", "/grievance/OLD");
  expect(screen.getByText("How it was resolved")).toBeInTheDocument();
  expect(screen.getByText("Check the receipt")).toBeInTheDocument();
});
