"use client";

import { useEffect, useState } from "react";

import { apiFetch } from "@/lib/http";
import { useSession } from "@/lib/hooks/use-session";

type NonceResponse = {
  nonce: string;
};

type VerifyResponse = {
  userId: string;
  phantomAddress: string;
  custodialAddress: string;
};

export function ConnectPanel() {
  const { session, setSession, refresh } = useSession();
  const [connecting, setConnecting] = useState(false);
  const [custodialAddress, setCustodialAddress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session.authenticated) {
      setCustodialAddress(null);
      return;
    }

    void apiFetch<{ custodialAddress: string }>("/api/custody/address", { method: "POST" })
      .then((resp) => setCustodialAddress(resp.custodialAddress))
      .catch((err) => {
        console.warn("Failed to load custody address", err);
      });
  }, [session.authenticated]);

  const handleConnect = async () => {
    setError(null);
    try {
      if (!(window as any).ethereum) {
        throw new Error("Phantom (EVM) wallet not detected");
      }

      setConnecting(true);
      const { BrowserProvider } = await import("ethers");
      const browserProvider = new BrowserProvider((window as any).ethereum);
      const signer = await browserProvider.getSigner();
      const account = await signer.getAddress();

      const { nonce } = await apiFetch<NonceResponse>("/api/auth/phantom/nonce", { method: "POST" });
      const message = `Sign in to Limitless Trading POC: ${nonce}`;
      const signature = await signer.signMessage(message);

      const verifyRes = await apiFetch<VerifyResponse>("/api/auth/phantom/verify", {
        method: "POST",
        body: JSON.stringify({
          address: account,
          signature
        })
      });

      setSession({ authenticated: true, phantomAddress: verifyRes.phantomAddress, userId: verifyRes.userId });
      setCustodialAddress(verifyRes.custodialAddress);
      await apiFetch<{ custodialAddress: string }>("/api/custody/address", { method: "POST" })
        .then((resp) => setCustodialAddress(resp.custodialAddress))
        .catch((err) => {
          console.warn("Failed to fetch custody address", err);
        });
      await refresh();
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : "Failed to connect");
    } finally {
      setConnecting(false);
    }
  };
  return (
    <div className="rounded-xl border border-white/10 bg-slate-900/60 p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium">1. Connect Phantom</h2>
          <p className="text-xs text-slate-400">Authenticate with your Phantom EVM wallet to start the POC flow.</p>
        </div>
        <button
          type="button"
          onClick={handleConnect}
          disabled={connecting}
          className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-50 shadow hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {session.authenticated ? "Re-auth" : connecting ? "Connecting…" : "Connect"}
        </button>
      </div>

      <dl className="mt-4 space-y-2 text-xs text-slate-300">
        <div className="flex items-center gap-2">
          <dt className="w-32 text-slate-400">Phantom address</dt>
          <dd className="truncate font-mono text-[11px]">{session.phantomAddress ?? "—"}</dd>
        </div>
        <div className="flex items-center gap-2">
          <dt className="w-32 text-slate-400">Custodial address</dt>
          <dd className="truncate font-mono text-[11px]">{custodialAddress ?? "(request via custody endpoint)"}</dd>
        </div>
      </dl>
      {error ? <p className="mt-3 text-xs text-red-400">{error}</p> : null}
    </div>
  );
}
