import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { test, expect } from "vitest";
import LoginForm from "../components/login";
import ChangePassword from "../components/ChangePassword";
import { SessionContext } from "../app/session";
import { mockFetch } from "./fetch";

test("one click on the login page opens the demo account", async () => {
  const calls = mockFetch({ "POST /api/local/user/demo": [200, { user: { name: "Demo Citizen", demo: true } }] });
  render(
    <MemoryRouter initialEntries={["/login"]}>
      <Routes>
        <Route path="/login" element={<LoginForm />} />
        <Route path="/account" element={<p>Account page</p>} />
      </Routes>
    </MemoryRouter>,
  );
  await userEvent.click(screen.getByRole("button", { name: "Explore with the demo account" }));
  expect(await screen.findByText("Account page")).toBeInTheDocument();
  expect(calls[0].key).toBe("POST /api/local/user/demo");
});

test("the shared demo account cannot change its password", () => {
  mockFetch({});
  render(
    <SessionContext.Provider value={{ user: { name: "Demo Citizen", demo: true }, refresh: async () => {}, signOut: async () => {} }}>
      <MemoryRouter><ChangePassword /></MemoryRouter>
    </SessionContext.Provider>,
  );
  expect(screen.getByText(/shared demo account/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Change password" })).toBeDisabled();
});
