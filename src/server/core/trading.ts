import { Wallet, ethers } from "ethers";

import { env } from "@/server/core/env";
import { getOrCreateCustodyWallet, loadCustodyWallet, recordBalance, recordOrder } from "@/server/core/custody";
import { findOrCreateUser } from "@/server/core/users";
import { db, schema } from "@/server/db/client";
import { limitlessClient } from "@/vendors/limitless/client";
import { ensureLimitlessSession } from "@/vendors/limitless/session";
import { LimitlessMarket, LimitlessOrder } from "@/vendors/limitless/types";
import { getLimitlessDomain, LIMITLESS_ORDER_TYPES, signOrderWithEip712 } from "@/vendors/limitless/signing";
import { desc, eq } from "drizzle-orm";

const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const USDC_SCALE = 1_000_000;
const ORDER_SCALE = BigInt(1_000_000); // 1e6 (micro units)

type OutcomeType = "YES" | "NO";
type TradeIntent = "BUY" | "SELL";
export type WalletType = "custodial" | "phantom";

function fromScaled(amount: string | number | bigint, decimals = 6) {
  const value = BigInt(amount);
  const divisor = BigInt(10) ** BigInt(decimals);
  return Number(value) / Number(divisor);
}

function getOutcomeType(market: LimitlessMarket, outcomeId: string): OutcomeType {
  if (market.tokens.yes.toLowerCase() === outcomeId.toLowerCase()) {
    return "YES";
  }
  if (market.tokens.no.toLowerCase() === outcomeId.toLowerCase()) {
    return "NO";
  }
  throw new Error(`Outcome ${outcomeId} not found on market ${market.slug}`);
}

function bestPrice(market: LimitlessMarket, orderbook: Awaited<ReturnType<typeof limitlessClient.getOrderbook>>, type: OutcomeType, intent: TradeIntent) {
  const yesAsk = orderbook.asks?.[0]?.price ?? market.prices?.[0] ?? 0.5;
  const yesBid = orderbook.bids?.[0]?.price ?? market.prices?.[0] ?? 0.5;

  if (type === "YES") {
    return intent === "BUY" ? yesAsk : yesBid;
  }

  // Outcome NO: derive from tradePrices if available, otherwise mirror YES book.
  const tradePrices =
    intent === "BUY"
      ? market.tradePrices?.buy?.market?.[1] ??
        market.tradePrices?.buy?.limit?.[1]
      : market.tradePrices?.sell?.market?.[1] ??
        market.tradePrices?.sell?.limit?.[1];

  if (typeof tradePrices === "number") {
    return tradePrices;
  }

  // Fallback: mirror YES price.
  return intent === "BUY" ? Math.max(0.000001, 1 - yesAsk) : Math.max(0.000001, 1 - yesBid);
}

function minimumShares(market: LimitlessMarket) {
  const configured = market.settings?.minSize ? Number(market.settings.minSize) : 0;
  if (!configured) return 1;
  const shares = Math.ceil(configured / USDC_SCALE);
  return shares > 0 ? shares : 1;
}

function computeShares(targetNotional: number, unitPrice: number, minShares: number) {
  if (unitPrice <= 0) {
    throw new Error("Invalid price from orderbook");
  }

  const rawShares = Math.floor(targetNotional / unitPrice);
  const shares = Math.max(minShares, rawShares);
  if (shares <= 0) {
    throw new Error("Unable to compute positive share size with the current price");
  }
  return shares;
}

function buildLimitlessOrder(params: {
  makerAddress: string;
  tokenId: string;
  price: number;
  sharesScaled: bigint;
  side: TradeIntent;
  feeRateBps: number;
}): LimitlessOrder {
  const salt = BigInt(Date.now()) + BigInt(24 * 60 * 60 * 1000); // 24h window
  const takerAmount = params.sharesScaled;
  const priceScaled = BigInt(Math.round(params.price * 1_000_000));
  const makerAmount = (takerAmount * priceScaled) / BigInt(1_000_000);

  return {
    salt: salt.toString(),
    maker: ethers.getAddress(params.makerAddress),
    signer: ethers.getAddress(params.makerAddress),
    taker: ZERO_ADDRESS,
    tokenId: params.tokenId,
    makerAmount: makerAmount.toString(),
    takerAmount: takerAmount.toString(),
    expiration: "0",
    nonce: "0",
    feeRateBps: params.feeRateBps,
    side: params.side === "BUY" ? 0 : 1,
    signatureType: 2,
    price: Number(params.price.toFixed(6))
  };
}

function calculateBuyQuote(params: {
  market: LimitlessMarket;
  orderbook: Awaited<ReturnType<typeof limitlessClient.getOrderbook>>;
  outcomeId: string;
}) {
  const outcomeType = getOutcomeType(params.market, params.outcomeId);
  const price = bestPrice(params.market, params.orderbook, outcomeType, "BUY");
  const shares = computeShares(2, price, minimumShares(params.market));
  const sharesScaled = BigInt(shares) * ORDER_SCALE;

  return { price, shares, sharesScaled };
}

function quoteBuyOrder(params: {
  market: LimitlessMarket;
  orderbook: Awaited<ReturnType<typeof limitlessClient.getOrderbook>>;
  outcomeId: string;
  makerAddress: string;
  feeRateBps: number;
}) {
  const { price, shares, sharesScaled } = calculateBuyQuote(params);

  const order = buildLimitlessOrder({
    makerAddress: params.makerAddress,
    tokenId: params.outcomeId,
    price,
    sharesScaled,
    side: "BUY",
    feeRateBps: params.feeRateBps
  });

  return {
    order,
    price,
    shares,
    sharesScaled
  };
}

function sharesFromOrder(order: LimitlessOrder) {
  const amount = BigInt(order.takerAmount);
  return Number(amount / ORDER_SCALE);
}

export async function ensureUserAndCustody(phantomAddress: string) {
  const user = await findOrCreateUser(phantomAddress);
  const custody = await getOrCreateCustodyWallet(user.id);
  return { user, custody };
}

export async function fetchTargetMarket() {
  if (!env.TARGET_MARKET_SLUG) {
    throw new Error("TARGET_MARKET_SLUG not configured");
  }
  return limitlessClient.getMarket(env.TARGET_MARKET_SLUG);
}

export async function buyTwoDollars(input: { phantomAddress: string; outcomeId: string }) {
  const { user, custody } = await ensureUserAndCustody(input.phantomAddress);
  const market = await fetchTargetMarket();
  const orderbook = await limitlessClient.getOrderbook(market.slug);

  const custodyWallet = await loadCustodyWallet(user.id);
  const wallet = new Wallet(custodyWallet.privateKey);
  const session = await ensureLimitlessSession(wallet);
  const feeRateBps = session.profile.rank?.feeRateBps ?? 0;

  const { order, price, shares } = quoteBuyOrder({
    market,
    orderbook,
    outcomeId: input.outcomeId,
    makerAddress: custody.custodialAddress,
    feeRateBps
  });

  const signature = await signOrderWithEip712(wallet, order, "CLOB");
  const payload = {
    order: {
      ...order,
      signature
    },
    ownerId: session.profile.id,
    orderType: "GTC" as const,
    marketSlug: market.slug
  };

  const response = await limitlessClient.createOrder(payload, session.cookie);
  const notional = order.price * shares;

  const orderId = await recordOrder({
    userId: user.id,
    marketId: market.slug,
    outcomeId: input.outcomeId,
    side: "BUY",
    price: order.price,
    size: shares,
    notional,
    status: response.order.status,
    externalOrderId: response.order.id
  });

  return {
    walletType: "custodial" as const,
    orderId,
    externalOrderId: response.order.id,
    status: response.order.status,
    submittedPrice: order.price,
    shares,
    notional
  };
}

export async function preparePhantomBuy(input: {
  phantomAddress: string;
  outcomeId: string;
  loginMessage?: string;
  loginSignature?: string;
}) {
  await findOrCreateUser(input.phantomAddress);
  const market = await fetchTargetMarket();
  const orderbook = await limitlessClient.getOrderbook(market.slug);
  const { price, shares, sharesScaled } = calculateBuyQuote({
    market,
    orderbook,
    outcomeId: input.outcomeId
  });

  if (!input.loginMessage || !input.loginSignature) {
    const loginMessage = await limitlessClient.getSigningMessage();
    return {
      walletType: "phantom" as const,
      price,
      shares,
      loginMessage
    };
  }

  const signingMessageHex = ethers.hexlify(ethers.toUtf8Bytes(input.loginMessage));
  let login = await limitlessClient.login({
    address: input.phantomAddress,
    signingMessageHex,
    signature: input.loginSignature
  });

  if (!login.profile.rank?.feeRateBps) {
    login = await limitlessClient.login({
      address: input.phantomAddress,
      signingMessageHex,
      signature: input.loginSignature
    });
  }

  const feeRateBps = login.profile.rank?.feeRateBps ?? 0;
  const orderMessage = buildLimitlessOrder({
    makerAddress: input.phantomAddress,
    tokenId: input.outcomeId,
    price,
    sharesScaled,
    side: "BUY",
    feeRateBps
  });

  return {
    walletType: "phantom" as const,
    order: {
      domain: getLimitlessDomain("CLOB"),
      types: LIMITLESS_ORDER_TYPES,
      message: orderMessage
    },
    price,
    shares,
    loginMessage: input.loginMessage,
    feeRateBps
  };
}

export async function submitPhantomBuy(input: {
  phantomAddress: string;
  outcomeId: string;
  order: LimitlessOrder;
  loginMessage: string;
  loginSignature: string;
  orderSignature: string;
}) {
  const user = await findOrCreateUser(input.phantomAddress);

  if (input.order.maker.toLowerCase() !== input.phantomAddress.toLowerCase()) {
    throw new Error("Order maker must match Phantom address");
  }

  const signingMessageHex = ethers.hexlify(ethers.toUtf8Bytes(input.loginMessage));
  let login = await limitlessClient.login({
    address: input.phantomAddress,
    signingMessageHex,
    signature: input.loginSignature
  });

  if (!login.profile.rank?.feeRateBps) {
    login = await limitlessClient.login({
      address: input.phantomAddress,
      signingMessageHex,
      signature: input.loginSignature
    });
  }

  const expectedFeeRateBps = login.profile.rank?.feeRateBps ?? 0;
  if (input.order.feeRateBps !== expectedFeeRateBps) {
    throw new Error(`Invalid feeRateBps. Expected ${expectedFeeRateBps} but received ${input.order.feeRateBps}`);
  }

  const payload = {
    order: {
      ...input.order,
      signature: input.orderSignature
    },
    ownerId: login.profile.id,
    orderType: "GTC" as const,
    marketSlug: env.TARGET_MARKET_SLUG
  };

  const response = await limitlessClient.createOrder(payload, login.cookie);

  const price = Number(input.order.price);
  const shares = sharesFromOrder(input.order);
  const notional = price * shares;

  const orderId = await recordOrder({
    userId: user.id,
    marketId: env.TARGET_MARKET_SLUG,
    outcomeId: input.outcomeId,
    side: "BUY",
    price,
    size: shares,
    notional,
    status: response.order.status,
    externalOrderId: response.order.id
  });

  return {
    walletType: "phantom" as const,
    orderId,
    externalOrderId: response.order.id,
    status: response.order.status,
    submittedPrice: price,
    shares,
    notional
  };
}

export async function sellPosition(input: { phantomAddress: string; outcomeId: string }) {
  const { user, custody } = await ensureUserAndCustody(input.phantomAddress);
  const market = await fetchTargetMarket();
  const outcomeType = getOutcomeType(market, input.outcomeId);

  const custodyWallet = await loadCustodyWallet(user.id);
  const wallet = new Wallet(custodyWallet.privateKey);
  const session = await ensureLimitlessSession(wallet);

  const portfolio = await limitlessClient.getPortfolioPositions(session.cookie);
  const clobPosition = portfolio.clob.find((item) => item.market.slug === market.slug);

  if (!clobPosition) {
    throw new Error("No open position found on Limitless");
  }

  const balanceKey = outcomeType === "YES" ? "yes" : "no";
  const rawBalance = clobPosition.tokensBalance?.[balanceKey];
  const sharesScaled = rawBalance ? BigInt(rawBalance) : BigInt(0);

  if (sharesScaled <= BigInt(0)) {
    throw new Error("No tokens available to sell for the selected outcome");
  }

  const orderbook = await limitlessClient.getOrderbook(market.slug);
  const price = bestPrice(market, orderbook, outcomeType, "SELL");
  const shares = Number(sharesScaled) / USDC_SCALE;

  if (shares <= 0) {
    throw new Error("Calculated sell size is zero");
  }

  const feeRateBps = session.profile.rank?.feeRateBps ?? 0;
  const order = buildLimitlessOrder({
    makerAddress: custody.custodialAddress,
    tokenId: input.outcomeId,
    price,
    sharesScaled,
    side: "SELL",
    feeRateBps
  });

  const signature = await signOrderWithEip712(wallet, order, "CLOB");
  const payload = {
    order: {
      ...order,
      signature
    },
    ownerId: session.profile.id,
    orderType: "GTC" as const,
    marketSlug: market.slug
  };

  const response = await limitlessClient.createOrder(payload, session.cookie);
  const notional = order.price * shares;

  const orderId = await recordOrder({
    userId: user.id,
    marketId: market.slug,
    outcomeId: input.outcomeId,
    side: "SELL",
    price: order.price,
    size: shares,
    notional,
    status: response.order.status,
    externalOrderId: response.order.id
  });

  return {
    walletType: "custodial" as const,
    orderId,
    externalOrderId: response.order.id,
    status: response.order.status,
    submittedPrice: order.price,
    shares,
    notional
  };
}

export async function fetchPositions(phantomAddress: string) {
  const { user, custody } = await ensureUserAndCustody(phantomAddress);
  const market = await fetchTargetMarket();

  const custodyWallet = await loadCustodyWallet(user.id);
  const wallet = new Wallet(custodyWallet.privateKey);
  const session = await ensureLimitlessSession(wallet);

  const portfolio = await limitlessClient.getPortfolioPositions(session.cookie);
  const clobPosition = portfolio.clob.find((item) => item.market.slug === market.slug);
  if (!clobPosition) {
    return [];
  }

  const entries: Array<{
    marketId: string;
    outcomeId: string;
    outcomeName: string;
    avgPrice: number;
    shares: number;
    notional: number;
    pnl: number;
  }> = [];

  const yesBalanceRaw = clobPosition.tokensBalance?.yes;
  const noBalanceRaw = clobPosition.tokensBalance?.no;
  const yesData = clobPosition.positions?.yes;
  const noData = clobPosition.positions?.no;

  if (yesBalanceRaw && Number(yesBalanceRaw) > 0) {
    const shares = fromScaled(yesBalanceRaw);
    entries.push({
      marketId: market.slug,
      outcomeId: market.tokens.yes,
      outcomeName: "Yes",
      avgPrice: yesData?.fillPrice ? fromScaled(yesData.fillPrice) : market.prices?.[0] ?? 0,
      shares,
      notional: yesData?.marketValue ? fromScaled(yesData.marketValue) : shares * (market.prices?.[0] ?? 0),
      pnl:
        (yesData?.realisedPnl ? fromScaled(yesData.realisedPnl) : 0) +
        (yesData?.unrealizedPnl ? fromScaled(yesData.unrealizedPnl) : 0)
    });
  }

  if (noBalanceRaw && Number(noBalanceRaw) > 0) {
    const shares = fromScaled(noBalanceRaw);
    entries.push({
      marketId: market.slug,
      outcomeId: market.tokens.no,
      outcomeName: "No",
      avgPrice: noData?.fillPrice ? fromScaled(noData.fillPrice) : market.prices?.[1] ?? 0,
      shares,
      notional: noData?.marketValue ? fromScaled(noData.marketValue) : shares * (market.prices?.[1] ?? 0),
      pnl:
        (noData?.realisedPnl ? fromScaled(noData.realisedPnl) : 0) +
        (noData?.unrealizedPnl ? fromScaled(noData.unrealizedPnl) : 0)
    });
  }

  return entries;
}

export async function fetchBalances(phantomAddress: string) {
  const { user, custody } = await ensureUserAndCustody(phantomAddress);
  if (!env.BASE_RPC_URL || env.BASE_RPC_URL.includes("YOUR_KEY")) {
    throw new Error("BASE_RPC_URL not configured — update .env.local with a valid Base RPC URL before checking balances.");
  }

  const provider = new ethers.JsonRpcProvider(env.BASE_RPC_URL);
  const token = new ethers.Contract(
    USDC_BASE,
    ["function balanceOf(address) view returns (uint256)", "function decimals() view returns (uint8)"],
    provider
  );

  const [balanceRaw, decimals] = await Promise.all([token.balanceOf(custody.custodialAddress), token.decimals()]);
  const free = Number(ethers.formatUnits(balanceRaw, decimals));

  let locked = 0;
  try {
    const custodyWallet = await loadCustodyWallet(user.id);
    const wallet = new Wallet(custodyWallet.privateKey);
    const session = await ensureLimitlessSession(wallet);
    const lockedBalance = await limitlessClient.getLockedBalance(env.TARGET_MARKET_SLUG, session.cookie);
    locked = lockedBalance.collateral?.balance
      ? Number(lockedBalance.collateral.balance) / USDC_SCALE
      : 0;
  } catch (error) {
    console.warn("Failed to fetch locked balance from Limitless", error);
  }

  await recordBalance(user.id, free);

  return [
    {
      asset: "USDC",
      free,
      locked
    }
  ];
}

export async function withdrawToPhantom(input: { phantomAddress: string; amount: string }) {
  const { user } = await ensureUserAndCustody(input.phantomAddress);
  if (!env.BASE_RPC_URL || env.BASE_RPC_URL.includes("YOUR_KEY")) {
    throw new Error("BASE_RPC_URL not configured — update .env.local with a valid Base RPC URL before withdrawing.");
  }

  const provider = new ethers.JsonRpcProvider(env.BASE_RPC_URL);
  const custodyWallet = await loadCustodyWallet(user.id);
  const wallet = new Wallet(custodyWallet.privateKey, provider);
  const token = new ethers.Contract(
    USDC_BASE,
    ["function transfer(address to, uint256 value) public returns (bool)", "function decimals() view returns (uint8)"],
    wallet
  );

  const decimals: number = await token.decimals();
  const amount = ethers.parseUnits(input.amount, decimals);
  const tx = await token.transfer(ethers.getAddress(input.phantomAddress), amount);

  await db
    .insert(schema.balances)
    .values({ userId: user.id, usdc: "0" })
    .onConflictDoUpdate({ target: schema.balances.userId, set: { usdc: "0" } });

  return { hash: tx.hash };
}

export async function listRecentOrders(phantomAddress: string) {
  const { user } = await ensureUserAndCustody(phantomAddress);
  return db
    .select()
    .from(schema.orders)
    .where(eq(schema.orders.userId, user.id))
    .orderBy(desc(schema.orders.createdAt))
    .limit(20);
}
