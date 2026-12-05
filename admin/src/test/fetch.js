import { vi } from "vitest";

// Replaces fetch with a router: { "PUT /api/local/x": (init) => [status, body] }.
// Unmatched requests fail the test with a clear message.
export function mockFetch(routes) {
  const calls = [];
  const fetchMock = vi.fn(async (url, init = {}) => {
    const method = (init.method || "GET").toUpperCase();
    const key = `${method} ${url}`;
    calls.push({ key, url, init });
    const handler = routes[key];
    if (!handler) throw new Error(`Unexpected request: ${key}`);
    const [status, body] = typeof handler === "function" ? await handler(init) : handler;
    return new Response(JSON.stringify(body ?? {}), { status, headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchMock);
  return calls;
}
