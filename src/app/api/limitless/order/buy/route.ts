import { NextResponse } from "next/server";

import { requireUserSession, unauthorizedResponse } from "@/server/core/auth";
import { buyTwoDollars } from "@/server/core/trading";
import { mapErrorToHttp } from "@/server/core/errors";

interface BuyBody {
  outcomeId: string;
  walletType?: "custodial" | "phantom";
}

export async function POST(request: Request) {
  const session = await requireUserSession();
  if (!session) {
    return unauthorizedResponse();
  }

  try {
    const body = (await request.json()) as BuyBody;
    if (!body.outcomeId) {
      return NextResponse.json({ error: "outcomeId is required" }, { status: 400 });
    }

    if (body.walletType && body.walletType !== "custodial") {
      return NextResponse.json({ error: "Use the Phantom endpoints for non-custodial trading." }, { status: 400 });
    }

    const order = await buyTwoDollars({
      phantomAddress: session.phantomAddress!,
      outcomeId: body.outcomeId
    });

    return NextResponse.json(order);
  } catch (error) {
    console.error("[limitless][order][buy]", error);
    const { status, message } = mapErrorToHttp(error);
    return NextResponse.json({ error: message }, { status });
  }
}
