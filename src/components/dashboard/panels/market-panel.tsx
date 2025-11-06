"use client";

import { useEffect, useMemo, useState } from "react";
import type { BrowserProvider } from "ethers";

import { apiFetch } from "@/lib/http";
import { useSession } from "@/lib/hooks/use-session";
import { MarketSummary } from "@/lib/types";
import { LimitlessOrder } from "@/vendors/limitless/types";

interface OrderResponse {
  externalOrderId: string;
  status: string;
  submittedPrice: number;
  shares: number;
  notional: number;
  walletType: WalletType;
}

type WalletType = "custodial" | "phantom";

interface PhantomPreparedOrder {
  domain: {
    name: string;
    version: string;
    chainId: number;
    verifyingContract: string;
  };
  types: Record<string, Array<{ name: string; type: string }>>;
  message: LimitlessOrder;
}

interface PhantomPrepareResponse {
  walletType: WalletType;
  order?: PhantomPreparedOrder;
  price: number;
  shares: number;
  loginMessage: string;
  feeRateBps?: number;
}

export function MarketPanel() {
  const { session } = useSession();
  const [market, setMarket] = useState<MarketSummary | null>(null);
  const [selectedOutcome, setSelectedOutcome] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [buying, setBuying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [walletType, setWalletType] = useState<WalletType>("custodial");

  useEffect(() => {
    if (!session.authenticated) {
      setMarket(null);
      return;
    }

    setLoading(true);
    void apiFetch<MarketSummary>("/api/limitless/market")
      .then((data) => {
        setMarket(data);
        setSelectedOutcome(data.outcomes[0]?.id ?? null);
      })
      .catch((err) => {
        console.error(err);
        setError("Failed to load market data");
      })
      .finally(() => setLoading(false));
  }, [session.authenticated]);

  const selected = useMemo(() => market?.outcomes.find((o) => o.id === selectedOutcome), [market, selectedOutcome]);
  const bestPrice = selected?.bestAsk ?? selected?.bestBid ?? null;

  const handlePhantomBuy = async (outcomeId: string) => {
    if (!(window as any).ethereum) {
      throw new Error("Phantom (EVM) wallet not detected");
    }

    const { BrowserProvider } = await import("ethers");
    const provider = new BrowserProvider((window as any).ethereum);

    await ensureBaseNetwork(provider);

    const signer = await provider.getSigner();
    const address = await signer.getAddress();

    if (session.phantomAddress && address.toLowerCase() !== session.phantomAddress.toLowerCase()) {
      throw new Error("Connected wallet does not match signed-in Phantom address");
    }

    let preparation = await apiFetch<PhantomPrepareResponse>("/api/limitless/order/buy/prepare", {
      method: "POST",
      body: JSON.stringify({ outcomeId })
    });

    let loginMessage = preparation.loginMessage;
    const loginSignature = await signer.signMessage(loginMessage);

    if (!preparation.order) {
      const secondStage = await apiFetch<PhantomPrepareResponse>("/api/limitless/order/buy/prepare", {
        method: "POST",
        body: JSON.stringify({ outcomeId, loginMessage, loginSignature })
      });

      if (!secondStage.order) {
        throw new Error("Failed to prepare Limitless order payload");
      }

      preparation = secondStage;
      loginMessage = secondStage.loginMessage;
    }

    if (!preparation.order) {
      throw new Error("Limitless order payload missing after preparation");
    }

    const messageForSigning: Record<string, string | bigint | number> = {
      ...preparation.order.message,
      salt: BigInt(preparation.order.message.salt),
      maker: preparation.order.message.maker,
      signer: preparation.order.message.signer,
      taker: preparation.order.message.taker,
      tokenId: BigInt(preparation.order.message.tokenId),
      makerAmount: BigInt(preparation.order.message.makerAmount),
      takerAmount: BigInt(preparation.order.message.takerAmount),
      expiration: BigInt(preparation.order.message.expiration ?? "0"),
      nonce: BigInt(preparation.order.message.nonce ?? "0"),
      feeRateBps: BigInt(preparation.order.message.feeRateBps ?? "0"),
      side: Number(preparation.order.message.side),
      signatureType: Number(preparation.order.message.signatureType)
    };

    const orderSignature = await signer.signTypedData(
      preparation.order.domain,
      preparation.order.types,
      messageForSigning
    );

    const response = await apiFetch<OrderResponse>("/api/limitless/order/buy/submit", {
      method: "POST",
      body: JSON.stringify({
        outcomeId,
        order: {
          ...preparation.order.message,
          makerAmount: preparation.order.message.makerAmount,
          takerAmount: preparation.order.message.takerAmount
        },
        loginMessage,
        loginSignature,
        orderSignature
      })
    });

    setConfirmation(
      `Order ${response.externalOrderId} (${response.status}) · ${response.shares.toFixed(2)} @ $${response.submittedPrice.toFixed(4)} (${response.walletType})`
    );
  };

  const ensureBaseNetwork = async (provider: BrowserProvider) => {
    const baseChainParams = {
      chainId: "0x2105",
      chainName: "Base",
      nativeCurrency: {
        name: "Base Ether",
        symbol: "ETH",
        decimals: 18
      },
      rpcUrls: ["https://mainnet.base.org"],
      blockExplorerUrls: ["https://basescan.org"]
    };

    try {
      await provider.send("wallet_switchEthereumChain", [{ chainId: baseChainParams.chainId }]);
    } catch (error: any) {
      if (error?.code === 4902) {
        await provider.send("wallet_addEthereumChain", [baseChainParams]);
      } else {
        throw error;
      }
    }
  };

  const handleBuy = async () => {
    if (!selectedOutcome) return;
    setError(null);
    setConfirmation(null);
    try {
      setBuying(true);
      if (walletType === "custodial") {
        const response = await apiFetch<OrderResponse>("/api/limitless/order/buy", {
          method: "POST",
          body: JSON.stringify({ outcomeId: selectedOutcome, walletType })
        });
        setConfirmation(
          `Order ${response.externalOrderId} (${response.status}) · ${response.shares.toFixed(2)} @ $${response.submittedPrice.toFixed(4)} (${response.walletType})`
        );
      } else {
        await handlePhantomBuy(selectedOutcome);
      }
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Buy failed");
    } finally {
      setBuying(false);
    }
  };

  return (
    <div className="rounded-xl border border-white/10 bg-slate-900/60 p-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-medium">2. Target market</h2>
          <p className="text-xs text-slate-400">Buy a $2 position on the official Limitless market.</p>
        </div>
        <span className="rounded border border-slate-700 px-2 py-1 text-[11px] uppercase tracking-wide text-slate-400">
          ${"2.00"}
        </span>
      </div>

      {loading ? (
        <p className="mt-4 text-xs text-slate-500">Loading market…</p>
      ) : market ? (
        <div className="mt-4 space-y-3 text-sm">
          <div>
            <p className="text-slate-200">{market.question}</p>
            <p className="text-xs text-slate-500">Market ID: {market.id}</p>
          </div>

          <div className="flex gap-2 text-xs">
            <button
              type="button"
              onClick={() => setWalletType("custodial")}
              className={`rounded-md border px-3 py-1 ${walletType === "custodial" ? "border-sky-400 bg-sky-500/10" : "border-slate-700 bg-slate-900"}`}
            >
              Custodial wallet
            </button>
            <button
              type="button"
              onClick={() => setWalletType("phantom")}
              className={`rounded-md border px-3 py-1 ${walletType === "phantom" ? "border-sky-400 bg-sky-500/10" : "border-slate-700 bg-slate-900"}`}
            >
              Phantom wallet
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {market.outcomes.map((outcome) => (
              <button
                key={outcome.id}
                type="button"
                onClick={() => setSelectedOutcome(outcome.id)}
                className={`rounded-lg border px-3 py-2 text-left text-xs transition ${
                  outcome.id === selectedOutcome
                    ? "border-sky-400 bg-sky-500/10 text-slate-100"
                    : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
                }`}
              >
                <span className="block text-[11px] uppercase tracking-wide text-slate-400">Outcome</span>
                <span className="block text-sm font-medium">{outcome.name}</span>
                <span className="mt-1 block text-[11px] text-slate-400">
                  Ask: {outcome.bestAsk ? outcome.bestAsk.toFixed(2) : "—"} · Bid: {" "}
                  {outcome.bestBid ? outcome.bestBid.toFixed(2) : "—"}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-4 py-3 text-xs">
            <div className="space-y-1">
              <p className="text-slate-400">Best price</p>
              <p className="text-slate-100">{bestPrice ? `$${bestPrice.toFixed(2)}` : "—"}</p>
            </div>
            <button
              type="button"
              onClick={handleBuy}
              disabled={!session.authenticated || !selectedOutcome || buying}
              className="rounded-md bg-emerald-500 px-4 py-2 text-xs font-semibold text-emerald-50 shadow hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {buying ? "Submitting…" : "Buy $2"}
            </button>
          </div>

          {confirmation ? <p className="text-xs text-emerald-400">{confirmation}</p> : null}
          {error ? <p className="text-xs text-red-400">{error}</p> : null}
        </div>
      ) : (
        <p className="mt-4 text-xs text-slate-500">Sign in to view the market.</p>
      )}
    </div>
  );
}
