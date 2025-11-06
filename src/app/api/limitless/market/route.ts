import { NextResponse } from "next/server";

import { requireUserSession, unauthorizedResponse } from "@/server/core/auth";
import { fetchTargetMarket } from "@/server/core/trading";
import { mapErrorToHttp } from "@/server/core/errors";
import { limitlessClient } from "@/vendors/limitless/client";

export async function GET() {
  const session = await requireUserSession();
  if (!session) {
    return unauthorizedResponse();
  }

  try {
    const market = await fetchTargetMarket();
    const orderbook = await limitlessClient.getOrderbook(market.slug);
    const yesBestAsk = orderbook.asks?.[0]?.price ?? market.prices?.[0] ?? 0;
    const yesBestBid = orderbook.bids?.[0]?.price ?? market.prices?.[0] ?? 0;
    const noBestAsk = Math.max(0.000001, 1 - yesBestBid);
    const noBestBid = Math.max(0.000001, 1 - yesBestAsk);

    return NextResponse.json({
      id: market.id,
      slug: market.slug,
      question: market.title,
      outcomes: [
        {
          id: market.tokens.yes,
          name: "Yes",
          bestAsk: yesBestAsk,
          bestBid: yesBestBid
        },
        {
          id: market.tokens.no,
          name: "No",
          bestAsk: noBestAsk,
          bestBid: noBestBid
        }
      ]
    });
  } catch (error) {
    console.error("[limitless][market]", error);
    const { status, message } = mapErrorToHttp(error);
    return NextResponse.json({ error: message }, { status });
  }
}
