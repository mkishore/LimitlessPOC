import { NextResponse } from "next/server";

import { requireUserSession, unauthorizedResponse } from "@/server/core/auth";
import { sellPosition } from "@/server/core/trading";
import { mapErrorToHttp } from "@/server/core/errors";

interface SellBody {
  outcomeId: string;
}

export async function POST(request: Request) {
  const session = await requireUserSession();
  if (!session) {
    return unauthorizedResponse();
  }

  try {
    const body = (await request.json()) as SellBody;
    if (!body.outcomeId) {
      return NextResponse.json({ error: "outcomeId is required" }, { status: 400 });
    }

    const order = await sellPosition({
      phantomAddress: session.phantomAddress!,
      outcomeId: body.outcomeId
    });

    return NextResponse.json(order);
  } catch (error) {
    console.error("[limitless][order][sell]", error);
    const { status, message } = mapErrorToHttp(error);
    return NextResponse.json({ error: message }, { status });
  }
}
