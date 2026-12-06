import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { test, expect } from "vitest";
import Login from "../components/login";
import { mockFetch } from "./fetch";

test("the officer demo opens for the chosen department", async () => {
  const calls = mockFetch({ "POST /api/local/staff/demo": [200, { departmentName: "Telecommunications" }] });
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={["/login"]}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/clients" element={<p>Grievance list</p>} />
      </Routes>
    </MemoryRouter>,
  );
  await user.selectOptions(screen.getByLabelText("Demo department"), "telecommunications");
  await user.click(screen.getByRole("button", { name: "Open the demo" }));
  expect(await screen.findByText("Grievance list")).toBeInTheDocument();
  expect(JSON.parse(calls[0].init.body)).toEqual({ department: "telecommunications" });
});
