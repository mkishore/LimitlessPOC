"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

import { apiFetch } from "@/lib/http";
import { useSession } from "@/lib/hooks/use-session";
import { BalanceSummary } from "@/lib/types";

interface WithdrawResponse {
  hash: string;
}

export function WithdrawPanel() {
  const { session } = useSession();
  const [balances, setBalances] = useState<BalanceSummary[]>([]);
  const [amount, setAmount] = useState("1.00");
  const [withdrawing, setWithdrawing] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadBalances = useCallback(async () => {
    if (!session.authenticated) {
      setBalances([]);
      return;
    }

    try {
      const data = await apiFetch<BalanceSummary[]>("/api/limitless/balances");
      const normalized = data.map((balance) => ({
        ...balance,
        free: Number(balance.free),
        locked: Number(balance.locked)
      }));
      setBalances(normalized);
    } catch (err) {
      console.error(err);
      setError("Failed to load balances");
    }
  }, [session.authenticated]);

  useEffect(() => {
    void loadBalances();
  }, [loadBalances]);

  const handleWithdraw = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!amount) return;
    setWithdrawing(true);
    setError(null);
    setTxHash(null);
    try {
      const response = await apiFetch<WithdrawResponse>("/api/custody/withdraw", {
        method: "POST",
        body: JSON.stringify({ amountUSDC: amount })
      });
      setTxHash(response.hash);
      await loadBalances();
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Withdrawal failed");
    } finally {
      setWithdrawing(false);
    }
  };

  return (
    <div className="rounded-xl border border-white/10 bg-slate-900/60 p-4">
      <h2 className="text-lg font-medium">4. Withdraw</h2>
      <p className="text-xs text-slate-400">Transfer USDC from the custodial wallet back to your Phantom address.</p>

      <div className="mt-4 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs">
        <p className="text-slate-500">Balances</p>
        <ul className="mt-2 space-y-1 text-slate-300">
          {balances.map((balance) => (
            <li key={balance.asset} className="flex justify-between">
              <span>{balance.asset}</span>
              <span>
                {balance.free.toFixed(2)}
                <span className="text-slate-500"> (locked {balance.locked.toFixed(2)})</span>
              </span>
            </li>
          ))}
          {!balances.length ? <li className="text-slate-500">No balances reported yet.</li> : null}
        </ul>
      </div>

      <form className="mt-4 space-y-3" onSubmit={handleWithdraw}>
        <div className="space-y-1 text-xs">
          <label htmlFor="amount" className="text-slate-400">
            Amount (USDC)
          </label>
          <input
            id="amount"
            name="amount"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 focus:border-sky-400 focus:outline-none"
            placeholder="1.00"
            type="number"
            step="0.01"
            min="0"
            disabled={!session.authenticated}
          />
        </div>
        <button
          type="submit"
          disabled={!session.authenticated || withdrawing}
          className="w-full rounded-md bg-sky-500 py-2 text-sm font-semibold text-slate-50 hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {withdrawing ? "Submitting…" : "Withdraw to Phantom"}
        </button>
      </form>

      {txHash ? (
        <p className="mt-3 text-xs text-emerald-400">
          Withdrawal submitted. Tx hash:
          <span className="ml-1 font-mono">{txHash}</span>
        </p>
      ) : null}
      {error ? <p className="mt-3 text-xs text-red-400">{error}</p> : null}
    </div>
  );
}
