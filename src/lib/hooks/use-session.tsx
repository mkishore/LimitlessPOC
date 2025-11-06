import { ReactNode, createContext, useContext, useEffect, useMemo, useState } from "react";

import { apiFetch } from "@/lib/http";
import { SessionState } from "@/lib/types";

interface SessionContextValue {
  session: SessionState;
  setSession: (session: SessionState) => void;
  refresh: () => Promise<void>;
  loading: boolean;
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState>({ authenticated: false });
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    setLoading(true);
    try {
      const data = await apiFetch<SessionState>("/api/session");
      setSession(data);
    } catch (error) {
      console.error("Failed to refresh session", error);
      setSession({ authenticated: false });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const value = useMemo(
    () => ({
      session,
      setSession,
      refresh,
      loading
    }),
    [session, loading]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) {
    throw new Error("useSession must be used within SessionProvider");
  }
  return context;
}
