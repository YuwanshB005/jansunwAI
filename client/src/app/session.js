import { createContext, useContext } from "react";

// The logged-in citizen, shared by the shell and every page. `user` is
// undefined while checking, null when logged out. Outside the provider (in
// unit tests) it reports "still checking" and its actions do nothing.
export const SessionContext = createContext({ user: undefined, refresh: async () => {}, signOut: async () => {} });

export function useSession() {
  return useContext(SessionContext);
}
