"use client";

import { ConnectPanel } from "@/components/dashboard/panels/connect-panel";
import { MarketPanel } from "@/components/dashboard/panels/market-panel";
import { PositionPanel } from "@/components/dashboard/panels/position-panel";
import { WithdrawPanel } from "@/components/dashboard/panels/withdraw-panel";

export function DashboardShell() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 px-4 py-10 lg:px-0">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Limitless Trading POC</h1>
        <p className="text-sm text-slate-400">
          Connect Phantom, trade the target Limitless market using a custodial wallet, and withdraw USDC back to your
          address.
        </p>
      </header>
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <ConnectPanel />
        <MarketPanel />
      </section>
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <PositionPanel />
        <WithdrawPanel />
      </section>
    </main>
  );
}
