import { render, screen } from "@testing-library/react";
import { test, expect } from "vitest";
import Sources from "../ui/Sources";

test("links a citation to the cited PDF page", () => {
  render(<Sources sources={[{ n: 1, title: "Postal charter", page: 4, url: "https://example.test/post.pdf" }]} />);
  expect(screen.getByRole("link", { name: /Postal charter/ })).toHaveAttribute("href", "https://example.test/post.pdf#page=4");
});
