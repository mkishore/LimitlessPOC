import { Wallet, ethers } from "ethers";

import { limitlessClient } from "@/vendors/limitless/client";
import { LimitlessLoginResponse } from "@/vendors/limitless/types";

interface LimitlessSession {
  cookie: string;
  profile: LimitlessLoginResponse;
  expiresAt: number;
}

const SESSION_TTL_MS = 10 * 60 * 1000; // 10 minutes
const sessionCache = new Map<string, LimitlessSession>();

function toHexMessage(message: string) {
  const bytes = ethers.toUtf8Bytes(message);
  return ethers.hexlify(bytes);
}

export async function ensureLimitlessSession(wallet: Wallet, forceRefresh = false) {
  const address = wallet.address.toLowerCase();
  const cached = sessionCache.get(address);

  if (!forceRefresh && cached && cached.expiresAt > Date.now() + 60_000) {
    return cached;
  }

  const signingMessage = await limitlessClient.getSigningMessage();
  const signature = await wallet.signMessage(signingMessage);
  const signingMessageHex = toHexMessage(signingMessage);
  const login = await limitlessClient.login({
    address: wallet.address,
    signingMessageHex,
    signature
  });

  const session: LimitlessSession = {
    cookie: login.cookie,
    profile: login.profile,
    expiresAt: Date.now() + SESSION_TTL_MS
  };

  sessionCache.set(address, session);
  return session;
}

export function clearLimitlessSession(address: string) {
  sessionCache.delete(address.toLowerCase());
}
