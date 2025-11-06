import { NextResponse } from "next/server";

import { getUserSession } from "@/server/core/auth";

export async function GET() {
  const session = await getUserSession();
  if (!session.userId || !session.phantomAddress) {
    return NextResponse.json({ authenticated: false });
  }

  return NextResponse.json({
    authenticated: true,
    phantomAddress: session.phantomAddress,
    userId: session.userId
  });
}
