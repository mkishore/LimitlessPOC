export interface SessionState {
  authenticated: boolean;
  phantomAddress?: string;
  userId?: string;
}

export interface MarketSummary {
  id: number;
  slug: string;
  question: string;
  outcomes: Array<{
    id: string;
    name: string;
    bestBid?: number;
    bestAsk?: number;
  }>;
}

export interface PositionSummary {
  marketId: string;
  outcomeId: string;
  outcomeName: string;
  avgPrice: number;
  shares: number;
  notional: number;
  pnl: number;
}

export interface BalanceSummary {
  asset: string;
  free: number;
  locked: number;
}
