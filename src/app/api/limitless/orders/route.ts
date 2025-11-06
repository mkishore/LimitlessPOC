import { NextResponse } from "next/server";

import { requireUserSession, unauthorizedResponse } from "@/server/core/auth";
import { listRecentOrders } from "@/server/core/trading";

export async function GET() {
  const session = await requireUserSession();
  if (!session) {
    return unauthorizedResponse();
  }

  const orders = await listRecentOrders(session.phantomAddress!);
  return NextResponse.json(orders);
}
