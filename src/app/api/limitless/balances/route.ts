import { NextResponse } from "next/server";

import { requireUserSession, unauthorizedResponse } from "@/server/core/auth";
import { fetchBalances } from "@/server/core/trading";
import { mapErrorToHttp } from "@/server/core/errors";

export async function GET() {
  const session = await requireUserSession();
  if (!session) {
    return unauthorizedResponse();
  }

  try {
    const balances = await fetchBalances(session.phantomAddress!);
    return NextResponse.json(balances);
  } catch (error) {
    console.error("[limitless][balances]", error);
    const { status, message } = mapErrorToHttp(error);
    return NextResponse.json({ error: message }, { status });
  }
}
