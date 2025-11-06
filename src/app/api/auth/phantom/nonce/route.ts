import { randomBytes } from "node:crypto";

import { NextResponse } from "next/server";

import { getSession } from "@/server/core/session";

export async function POST() {
  const session = await getSession();
  const nonce = randomBytes(16).toString("hex");
  session.nonce = nonce;
  await session.save();
  return NextResponse.json({ nonce });
}
