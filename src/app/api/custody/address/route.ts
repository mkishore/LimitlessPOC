import { NextResponse } from "next/server";

import { requireUserSession, unauthorizedResponse } from "@/server/core/auth";
import { getOrCreateCustodyWallet } from "@/server/core/custody";
import { mapErrorToHttp } from "@/server/core/errors";

export async function POST() {
  const session = await requireUserSession();
  if (!session) {
    return unauthorizedResponse();
  }

  try {
    const wallet = await getOrCreateCustodyWallet(session.userId);
    return NextResponse.json({ custodialAddress: wallet.custodialAddress });
  } catch (error) {
    console.error("[custody][address]", error);
    const { status, message } = mapErrorToHttp(error);
    return NextResponse.json({ error: message }, { status });
  }
}
