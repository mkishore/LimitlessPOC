import { NextResponse } from "next/server";

import { requireUserSession, unauthorizedResponse } from "@/server/core/auth";
import { fetchPositions } from "@/server/core/trading";
import { mapErrorToHttp } from "@/server/core/errors";

export async function GET() {
  const session = await requireUserSession();
  if (!session) {
    return unauthorizedResponse();
  }

  try {
    const positions = await fetchPositions(session.phantomAddress!);
    return NextResponse.json(positions);
  } catch (error) {
    console.error("[limitless][positions]", error);
    const { status, message } = mapErrorToHttp(error);
    return NextResponse.json({ error: message }, { status });
  }
}
