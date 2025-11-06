"use client";

import { ReactNode } from "react";

import { SessionProvider } from "@/lib/hooks/use-session";

export function ClientProviders({ children }: { children: ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>;
}
