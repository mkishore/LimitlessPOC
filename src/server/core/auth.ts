import { NextResponse } from "next/server";

import { getSession, SessionData } from "@/server/core/session";

export type AuthenticatedSession = Awaited<ReturnType<typeof getSession>> & Required<Pick<SessionData, "userId" | "phantomAddress">>;

export async function getUserSession() {
  return getSession();
}

export async function requireUserSession(): Promise<AuthenticatedSession | null> {
  const session = await getSession();
  if (!session.userId || !session.phantomAddress) {
    return null;
  }
  return session as AuthenticatedSession;
}

export function unauthorizedResponse() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
