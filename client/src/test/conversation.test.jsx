import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { test, expect } from "vitest";
import Conversation from "../../../shared/Conversation";
import Sources from "../ui/Sources";
import { mockFetch } from "./fetch";

test("a citizen can reopen a case after receiving guidance", async () => {
  const url = "/api/local/grievance/conversation/citizen/G";
  const calls = mockFetch({
    [`GET ${url}`]: [200, { messages: [{ _id: "1", kind: "guidance", steps: ["Visit the counter"] }], awaitingFeedback: true }],
    [`POST ${url}`]: [201, {}],
  });
  render(<Conversation code="G" Sources={Sources} />);
  expect(await screen.findByText("Visit the counter")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Still not solved" }));
  await waitFor(() => expect(calls.some((call) => call.init.body?.includes("reopen"))).toBe(true));
});
