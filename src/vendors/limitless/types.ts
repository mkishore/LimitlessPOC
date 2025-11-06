export interface LimitlessMarket {
  id: number;
  slug: string;
  title: string;
  description: string;
  tradeType: "clob" | "amm" | "group";
  marketType: "single" | "group";
  prices: [number, number];
  tokens: {
    yes: string;
    no: string;
  };
  tradePrices?: {
    buy?: {
      market?: [number, number];
      limit?: [number, number];
    };
    sell?: {
      market?: [number, number];
      limit?: [number, number];
    };
  };
  settings?: {
    minSize?: string;
    maxSpread?: string;
  };
}

export interface LimitlessOrderbookLevel {
  price: number;
  size: number;
  side: "BUY" | "SELL";
}

export interface LimitlessOrderbook {
  bids: LimitlessOrderbookLevel[];
  asks: LimitlessOrderbookLevel[];
  tokenId: string;
  adjustedMidpoint?: number;
  maxSpread?: string;
  minSize?: string;
  lastTradePrice?: number;
}

export interface LimitlessLoginResponse {
  id: number;
  account: string;
  username?: string | null;
  displayName: string;
  bio?: string | null;
  client: string;
  pfpUrl?: string | null;
  smartWallet: string | null;
  isCreator?: boolean;
  isOnboarded?: boolean;
  isAdmin?: boolean;
  socialUrl?: string | null;
  hasTraded?: boolean;
  referralCode?: string | null;
  mode: string | null;
  tradeWalletOption?: string | null;
  tradeWalletChoosen?: boolean;
  rank?: {
    id?: number;
    name?: string;
    feeRateBps?: number;
  };
  points?: number;
  accumulativePoints?: number;
  isTop100?: boolean;
  referralData?: Array<unknown>;
  enrolledInPointsProgram?: boolean;
  leaderboardPosition?: number;
  referredUsersCount?: number;
}

export interface LimitlessOrder {
  salt: string | number;
  maker: string;
  signer: string;
  taker: string;
  tokenId: string;
  makerAmount: string | number;
  takerAmount: string | number;
  expiration: string | number;
  nonce: string | number;
  feeRateBps: number;
  side: number;
  signatureType: number;
  price: number;
  signature?: string;
}

export interface LimitlessCreateOrderRequest {
  order: LimitlessOrder & { signature: string };
  ownerId: number;
  orderType: "GTC" | "FOK";
  marketSlug: string;
}

export interface LimitlessCreateOrderResponse {
  order: {
    id: string;
    tokenId: string;
    maker: string;
    taker: string;
    makerAmount: string;
    takerAmount: string;
    price: number;
    status: string;
    nonce: string;
    side: number;
    signature?: string;
  };
  makerMatches?: Array<{
    orderId: string;
    amount: string;
    price: string;
  }>;
}

export interface LimitlessUserOrdersResponse {
  orders: Array<{
    id: string;
    side: "BUY" | "SELL";
    price: string;
    quantity: string;
    status: string;
    createdAt?: string;
  }>;
}

export interface LimitlessPortfolioPositions {
  clob: Array<{
    market: {
      slug: string;
      title: string;
      tokens?: {
        yes?: string;
        no?: string;
      };
      prices?: [number, number];
    };
    positions?: {
      yes?: {
        cost?: string;
        fillPrice?: string;
        marketValue?: string;
        realisedPnl?: string;
        unrealizedPnl?: string;
      };
      no?: {
        cost?: string;
        fillPrice?: string;
        marketValue?: string;
        realisedPnl?: string;
        unrealizedPnl?: string;
      };
    };
    tokensBalance?: {
      yes?: string;
      no?: string;
    };
  }>;
}

export interface LimitlessLockedBalanceResponse {
  collateral: {
    balance: number;
    symbol: string;
    decimals: number;
  };
  yes: number;
  no: number;
}
