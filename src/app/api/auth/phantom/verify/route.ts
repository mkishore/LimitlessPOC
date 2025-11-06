import { NextResponse } from "next/server";
import { verifyMessage } from "ethers";

import { ensureUserAndCustody } from "@/server/core/trading";
import { getSession } from "@/server/core/session";

interface VerifyBody {
  address: string;
  signature: string;
}

export async function POST(request: Request) {
  const session = await getSession();
  const nonce = session.nonce;
  if (!nonce) {
    return NextResponse.json({ error: "Nonce missing. Request a new nonce first." }, { status: 400 });
  }

  const body = (await request.json()) as VerifyBody;
  if (!body.address || !body.signature) {
    return NextResponse.json({ error: "address and signature are required" }, { status: 400 });
  }

  const message = `Sign in to Limitless Trading POC: ${nonce}`;
  const recovered = verifyMessage(message, body.signature);

  if (recovered.toLowerCase() !== body.address.toLowerCase()) {
    return NextResponse.json({ error: "Signature verification failed" }, { status: 401 });
  }

  const { user, custody } = await ensureUserAndCustody(body.address);
  session.userId = user.id;
  session.phantomAddress = body.address.toLowerCase();
  session.nonce = undefined;
  await session.save();

  return NextResponse.json({
    userId: user.id,
    phantomAddress: session.phantomAddress,
    custodialAddress: custody.custodialAddress
  });
}
