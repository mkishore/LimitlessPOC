"use client";

import { useCallback, useEffect, useState } from "react";

import { apiFetch } from "@/lib/http";
import { useSession } from "@/lib/hooks/use-session";
import { PositionSummary } from "@/lib/types";

interface OrderLog {
  id: string;
  side: string;
  status: string;
  price: string;
  size: string;
  createdAt: string;
}

export function PositionPanel() {
  const { session } = useSession();
  const [positions, setPositions] = useState<PositionSummary[]>([]);
  const [orders, setOrders] = useState<OrderLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [selling, setSelling] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session.authenticated) {
      setPositions([]);
      setOrders([]);
      return;
    }

    setLoading(true);
    try {
      const [pos, ord] = await Promise.all([
        apiFetch<PositionSummary[]>("/api/limitless/positions"),
        apiFetch<OrderLog[]>("/api/limitless/orders")
      ]);
      setPositions(pos);
      setOrders(ord);
    } catch (err) {
      console.error(err);
      setError("Failed to load positions");
    } finally {
      setLoading(false);
    }
  }, [session.authenticated]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSell = async (outcomeId: string) => {
    setSelling(outcomeId);
    setError(null);
    try {
      await apiFetch("/api/limitless/order/sell", {
        method: "POST",
        body: JSON.stringify({ outcomeId })
      });
      await load();
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Sell failed");
    } finally {
      setSelling(null);
    }
  };

  return (
    <div className="rounded-xl border border-white/10 bg-slate-900/60 p-4">
      <h2 className="text-lg font-medium">3. My position</h2>
      <p className="text-xs text-slate-400">Monitor your active trades, fills, and latest orders.</p>

      {loading ? <p className="mt-4 text-xs text-slate-500">Loading…</p> : null}

      {positions.length ? (
        <div className="mt-4 space-y-3 text-xs">
          {positions.map((position) => (
            <div key={position.outcomeId} className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-100">{position.outcomeName}</p>
                  <p className="text-[11px] text-slate-500">Shares: {position.shares.toFixed(2)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleSell(position.outcomeId)}
                  disabled={selling === position.outcomeId}
                  className="rounded-md bg-rose-500 px-3 py-1 text-[11px] font-semibold text-rose-50 hover:bg-rose-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {selling === position.outcomeId ? "Selling…" : "Sell All"}
                </button>
              </div>
              <dl className="grid grid-cols-2 gap-3 text-[11px] text-slate-300">
                <div>
                  <dt className="text-slate-500">Avg price</dt>
                  <dd>${position.avgPrice.toFixed(2)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Notional</dt>
                  <dd>${position.notional.toFixed(2)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">P&amp;L</dt>
                  <dd className={position.pnl >= 0 ? "text-emerald-400" : "text-rose-400"}>
                    ${position.pnl.toFixed(2)}
                  </dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-4 text-xs text-slate-500">No open positions yet.</p>
      )}

      <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-slate-500">Recent orders</h3>
      <div className="mt-2 max-h-40 space-y-2 overflow-y-auto text-[11px]">
        {orders.map((order) => (
          <div key={order.id} className="rounded border border-slate-800 bg-slate-950/50 p-2">
            <div className="flex items-center justify-between text-slate-300">
              <span>{order.side}</span>
              <span className="text-slate-500">{new Date(order.createdAt).toLocaleTimeString()}</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-slate-400">
              <span>${Number(order.price).toFixed(2)} × {Number(order.size).toFixed(2)}</span>
              <span className="uppercase tracking-wide">{order.status}</span>
            </div>
          </div>
        ))}
        {!orders.length ? <p className="text-slate-500">No orders submitted during this session.</p> : null}
      </div>

      {error ? <p className="mt-4 text-xs text-red-400">{error}</p> : null}
    </div>
  );
}
