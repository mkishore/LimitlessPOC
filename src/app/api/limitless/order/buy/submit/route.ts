import { NextResponse } from "next/server";

import { requireUserSession, unauthorizedResponse } from "@/server/core/auth";
import { mapErrorToHttp } from "@/server/core/errors";
import { submitPhantomBuy } from "@/server/core/trading";
import { LimitlessOrder } from "@/vendors/limitless/types";

interface SubmitBody {
  outcomeId: string;
  order: LimitlessOrder;
  loginMessage: string;
  loginSignature: string;
  orderSignature: string;
}

export async function POST(request: Request) {
  const session = await requireUserSession();
  if (!session) {
    return unauthorizedResponse();
  }

  try {
    const body = (await request.json()) as SubmitBody;
    if (!body.outcomeId || !body.order || !body.loginMessage || !body.loginSignature || !body.orderSignature) {
      return NextResponse.json({ error: "outcomeId, order, loginMessage, loginSignature, and orderSignature are required" }, { status: 400 });
    }

    const result = await submitPhantomBuy({
      phantomAddress: session.phantomAddress!,
      outcomeId: body.outcomeId,
      order: body.order,
      loginMessage: body.loginMessage,
      loginSignature: body.loginSignature,
      orderSignature: body.orderSignature
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("[limitless][order][buy][submit]", error);
    const { status, message } = mapErrorToHttp(error);
    return NextResponse.json({ error: message }, { status });
  }
}
