import { render, screen } from "@testing-library/react";
import { test, expect } from "vitest";
import RichText, { plainText } from "../../../shared/RichText";

test("AI answers show headings, lists and bold text instead of Markdown symbols", () => {
  const { container } = render(<RichText text={"### Checklist\n* **Bank:** link your KYC [2]\n2. File e-nomination\nDone."} />);
  expect(screen.getByText("Checklist")).toBeInTheDocument();
  expect(container.querySelectorAll("li")).toHaveLength(2);
  expect(screen.getByText("Bank:").tagName).toBe("STRONG");
  expect(container.textContent).not.toMatch(/\*\*|###/);
});

test("drafts put in the message box lose Markdown markers but keep list lines", () => {
  expect(plainText("**Checklist:**\n\n* **Bank:** link KYC\n- Keep the receipt")).toBe("Checklist:\n\n- Bank: link KYC\n- Keep the receipt");
});
