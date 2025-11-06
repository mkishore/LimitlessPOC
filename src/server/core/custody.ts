import { randomUUID } from "node:crypto";

import { Wallet, ethers } from "ethers";

import { decrypt, encrypt } from "@/server/core/kms";
import { db, schema } from "@/server/db/client";
import { eq } from "drizzle-orm";

export interface CustodyWallet {
  userId: string;
  custodialAddress: string;
  encryptedPrivateKey: string;
}

export async function getOrCreateCustodyWallet(userId: string): Promise<CustodyWallet> {
  const existing = await db.query.custodyWallets.findFirst({
    where: (table, { eq }) => eq(table.userId, userId)
  });

  if (existing) {
    return existing;
  }

  const wallet = Wallet.createRandom();
  const encryptedPrivateKey = encrypt(wallet.privateKey);

  await db.insert(schema.custodyWallets).values({
    userId,
    custodialAddress: wallet.address,
    encryptedPrivateKey
  });

  return {
    userId,
    custodialAddress: wallet.address,
    encryptedPrivateKey
  };
}

export async function loadCustodyWallet(userId: string) {
  const wallet = await db.query.custodyWallets.findFirst({
    where: (table, { eq }) => eq(table.userId, userId)
  });

  if (!wallet) {
    throw new Error(`Custody wallet missing for user ${userId}`);
  }

  const privateKey = decrypt(wallet.encryptedPrivateKey);
  return {
    userId,
    address: wallet.custodialAddress,
    privateKey
  };
}

export async function recordBalance(userId: string, usdc: number) {
  await db
    .insert(schema.balances)
    .values({ userId, usdc: usdc.toString() })
    .onConflictDoUpdate({
      target: schema.balances.userId,
      set: { usdc: usdc.toString() }
    });
}

export async function recordOrder(input: {
  userId: string;
  marketId: string;
  outcomeId: string;
  side: "BUY" | "SELL";
  price: number;
  size: number;
  notional: number;
  status: string;
  externalOrderId?: string;
}) {
  const id = randomUUID();
  await db.insert(schema.orders).values({
    id,
    userId: input.userId,
    marketId: input.marketId,
    outcomeId: input.outcomeId,
    side: input.side,
    price: input.price.toString(),
    size: input.size.toString(),
    notionalUsdc: input.notional.toString(),
    status: input.status,
    externalOrderId: input.externalOrderId
  });

  return id;
}

export async function createFill(input: {
  orderId: string;
  price: number;
  size: number;
  notional: number;
  tradeTimestamp: number;
}) {
  const id = randomUUID();
  await db.insert(schema.fills).values({
    id,
    orderId: input.orderId,
    price: input.price.toString(),
    size: input.size.toString(),
    notionalUsdc: input.notional.toString(),
    tradeTimestamp: input.tradeTimestamp
  });
  return id;
}
