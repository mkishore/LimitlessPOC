import { Wallet, ethers } from "ethers";

import { env } from "@/server/core/env";
import { LimitlessOrder } from "@/vendors/limitless/types";

export const LIMITLESS_ORDER_TYPES: Record<string, Array<{ name: string; type: string }>> = {
  Order: [
    { name: "salt", type: "uint256" },
    { name: "maker", type: "address" },
    { name: "signer", type: "address" },
    { name: "taker", type: "address" },
    { name: "tokenId", type: "uint256" },
    { name: "makerAmount", type: "uint256" },
    { name: "takerAmount", type: "uint256" },
    { name: "expiration", type: "uint256" },
    { name: "nonce", type: "uint256" },
    { name: "feeRateBps", type: "uint256" },
    { name: "side", type: "uint8" },
    { name: "signatureType", type: "uint8" }
  ]
};

type MarketKind = "CLOB" | "NEGRISK";

function getVerifyingContract(marketType: MarketKind) {
  return marketType === "NEGRISK" ? env.LIMITLESS_NEGRISK_CONTRACT : env.LIMITLESS_CLOB_CONTRACT;
}

export function getLimitlessDomain(marketType: MarketKind = "CLOB") {
  return {
    name: "Limitless CTF Exchange",
    version: "1",
    chainId: env.LIMITLESS_CHAIN_ID,
    verifyingContract: ethers.getAddress(getVerifyingContract(marketType))
  };
}

export async function signOrderWithEip712(wallet: Wallet, order: LimitlessOrder, marketType: MarketKind = "CLOB") {
  const domain = getLimitlessDomain(marketType);

  const value = {
    salt: BigInt(order.salt),
    maker: ethers.getAddress(order.maker),
    signer: ethers.getAddress(order.signer),
    taker: ethers.getAddress(order.taker),
    tokenId: BigInt(order.tokenId),
    makerAmount: BigInt(order.makerAmount),
    takerAmount: BigInt(order.takerAmount),
    expiration: BigInt(order.expiration ?? 0),
    nonce: BigInt(order.nonce ?? 0),
    feeRateBps: BigInt(order.feeRateBps ?? 0),
    side: Number(order.side ?? 0),
    signatureType: Number(order.signatureType ?? 0)
  };

  const signature = await wallet.signTypedData(domain, LIMITLESS_ORDER_TYPES, value);
  return signature;
}
