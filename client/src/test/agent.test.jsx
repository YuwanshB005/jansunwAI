import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { test, expect } from "vitest";
import Chatbot from "../components/Chatbot";
import { saveChat } from "../utilities/chat-storage";

test("restores the tool steps and review card for a prepared grievance", () => {
  saveChat([{
    role: "assistant",
    text: "Please review the draft.",
    steps: ["Prepared a grievance for review"],
    draft: { department: "Posts", description: "My parcel has not arrived." },
  }]);
  render(<MemoryRouter><Chatbot /></MemoryRouter>);
  expect(screen.getByText("Prepared a grievance for review")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Review and file" })).toHaveAttribute("href", "/file");
});
