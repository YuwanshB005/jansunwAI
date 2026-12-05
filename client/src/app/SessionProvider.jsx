import { useCallback, useEffect, useMemo, useState } from "react";
import { SessionContext } from "./session";
import { clearChat } from "../utilities/chat-storage";

export default function SessionProvider({ children }) {
  const [user, setUser] = useState(undefined);

  // The session cookie is HttpOnly, so ask the server who is logged in.
  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/local/user/username", { credentials: "include" });
      setUser(response.ok ? await response.json() : null);
    } catch {
      setUser(null);
    }
  }, []);

  const signOut = useCallback(async () => {
    await fetch("/api/local/user/logout", { credentials: "include" }).catch(() => {});
    clearChat();
    setUser(null);
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const value = useMemo(() => ({ user, refresh, signOut }), [user, refresh, signOut]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
