import { NextResponse } from "next/server";

import { requireUserSession, unauthorizedResponse } from "@/server/core/auth";
import { mapErrorToHttp } from "@/server/core/errors";
import { withdrawToPhantom } from "@/server/core/trading";

interface WithdrawRequest {
  amountUSDC: string;
}

export async function POST(request: Request) {
  const session = await requireUserSession();
  if (!session) {
    return unauthorizedResponse();
  }

  try {
    const body = (await request.json()) as WithdrawRequest;
    if (!body.amountUSDC) {
      return NextResponse.json({ error: "amountUSDC is required" }, { status: 400 });
    }

    const res = await withdrawToPhantom({
      phantomAddress: session.phantomAddress!,
      amount: body.amountUSDC
    });

    return NextResponse.json(res);
  } catch (error) {
    console.error("[custody][withdraw]", error);
    const { status, message } = mapErrorToHttp(error);
    return NextResponse.json({ error: message }, { status });
  }
}
