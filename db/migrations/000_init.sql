CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  phantom_address TEXT NOT NULL UNIQUE,
  created_at INTEGER DEFAULT (unixepoch()) NOT NULL
);

CREATE TABLE IF NOT EXISTS custody_wallets (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  custodial_address TEXT NOT NULL UNIQUE,
  encrypted_privkey TEXT NOT NULL,
  created_at INTEGER DEFAULT (unixepoch()) NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  market_id TEXT NOT NULL,
  outcome_id TEXT NOT NULL,
  side TEXT NOT NULL,
  price NUMERIC NOT NULL,
  size NUMERIC NOT NULL,
  notional_usdc NUMERIC NOT NULL,
  status TEXT NOT NULL,
  ext_order_id TEXT,
  created_at INTEGER DEFAULT (unixepoch()) NOT NULL
);

CREATE TABLE IF NOT EXISTS fills (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  trade_ts INTEGER NOT NULL,
  price NUMERIC NOT NULL,
  size NUMERIC NOT NULL,
  notional_usdc NUMERIC NOT NULL
);

CREATE TABLE IF NOT EXISTS balances (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  usdc NUMERIC NOT NULL,
  updated_at INTEGER DEFAULT (unixepoch()) NOT NULL
);
