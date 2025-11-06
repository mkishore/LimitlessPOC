import { cookies } from "next/headers";
import { getIronSession, IronSession } from "iron-session";

import { env } from "@/server/core/env";

export interface SessionData {
  userId?: string;
  phantomAddress?: string;
  nonce?: string;
}

const sessionOptions = {
  cookieName: "limitless_session",
  password: env.SESSION_SECRET,
  ttl: 60 * 60 * 24
};

export async function getSession(): Promise<IronSession<SessionData>> {
  return getIronSession<SessionData>(cookies(), sessionOptions);
}
