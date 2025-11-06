import { NextResponse } from "next/server";

import { requireUserSession, unauthorizedResponse } from "@/server/core/auth";
import { mapErrorToHttp } from "@/server/core/errors";
import { preparePhantomBuy } from "@/server/core/trading";

interface PrepareBody {
  outcomeId: string;
  loginSignature?: string;
  loginMessage?: string;
}

export async function POST(request: Request) {
  const session = await requireUserSession();
  if (!session) {
    return unauthorizedResponse();
  }

  try {
    const body = (await request.json()) as PrepareBody;
    if (!body.outcomeId) {
      return NextResponse.json({ error: "outcomeId is required" }, { status: 400 });
    }
    if (body.loginSignature && !body.loginMessage) {
      return NextResponse.json({ error: "loginMessage is required when loginSignature is provided" }, { status: 400 });
    }

    const result = await preparePhantomBuy({
      phantomAddress: session.phantomAddress!,
      outcomeId: body.outcomeId,
      loginMessage: body.loginMessage,
      loginSignature: body.loginSignature
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("[limitless][order][buy][prepare]", error);
    const { status, message } = mapErrorToHttp(error);
    return NextResponse.json({ error: message }, { status });
  }
}
