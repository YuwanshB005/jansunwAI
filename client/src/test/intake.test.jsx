import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { test, expect } from "vitest";
import { Review } from "../components/Intake";
import { mockFetch } from "./fetch";

test("reviews a reference and files the citizen's edited description", async () => {
  const calls = mockFetch({
    "GET /api/local/departments": [200, [{ name: "Posts", categories: { Delivery: ["Delayed delivery"] } }]],
    "POST /api/local/grievance": [201, { grievanceCode: "GRV-1" }],
  });
  const draft = {
    draftId: "d", department: "Posts", category: "Delivery", subcategory: "Delayed delivery", attachments: [],
    description: "Parcel late", reason: "A postal issue",
    facts: { referenceNumbers: ["EI123456789IN"] }, followUps: ["Booked when?"],
  };
  render(<MemoryRouter><Review draft={draft} /></MemoryRouter>);
  const user = userEvent.setup();
  expect(screen.getByText(/EI123456789IN/)).toBeInTheDocument();
  await user.type(screen.getByLabelText("Description"), " by two days");
  await user.type(screen.getByLabelText("Booked when?"), "Tuesday");
  await user.click(screen.getByRole("button", { name: "Submit grievance" }));
  const sent = JSON.parse(calls.at(-1).init.body);
  expect(sent.description).toBe("Parcel late by two days");
  expect(sent.remarks).toBe("Booked when? Tuesday");
});
