# Limitless Trading POC

This repository contains a full-stack Next.js proof of concept that demonstrates an end-to-end Limitless trading flow:

1. Connect a Phantom EVM wallet and create a custodial trading wallet on Base.
2. Buy $2 notional of a target Limitless prediction market outcome.
3. Show open positions, the latest fills, and order history.
4. Sell the position from the custodial wallet.
5. Withdraw USDC back to the connected Phantom wallet.

> ⚠️ This code is a developer POC. Do not deploy to production without a full security review and infrastructure hardening (KMS, secrets rotation, better session handling, etc.).

## Getting started

```bash
npm install
npm run migrate
npm run dev
```

The app starts on `http://localhost:3000`.

### Environment variables

Copy `.env.example` to `.env.local` and set:

| Variable | Purpose |
| --- | --- |
| `BASE_RPC_URL` | Base RPC endpoint for on-chain withdrawals (Alchemy/Infura/etc.). |
| `LIMITLESS_API_URL` | Limitless REST API base (defaults to `https://api.limitless.exchange`). |
| `LIMITLESS_CHAIN_ID` | Chain id for EIP-712 signing (defaults to `8453` for Base). |
| `LIMITLESS_CLOB_CONTRACT` | Limitless CLOB verifying contract (defaults to production address). |
| `LIMITLESS_NEGRISK_CONTRACT` | Limitless NegRisk verifying contract (defaults to production address). |
| `SESSION_SECRET` | Long random secret for `iron-session` cookie encryption. |
| `DEV_MASTER_KEY` | 32-byte secret for encrypting custodial private keys in SQLite. |
| `TARGET_MARKET_SLUG` | Slug/ID of the target market. Defaults to the impeachment market. |

SQLite is stored locally in `limitless.db`. Run `npm run migrate` to apply schema changes.

### Real trading checklist

1. Populate `.env.local` with the production Limitless endpoints and Base RPC (see table above).
2. Start the app with `npm run dev` and connect Phantom (EVM) to create the custodial wallet address.
3. Send USDC on Base to the custodial wallet (minimum order sizes are expressed in micro USDC, e.g. `50000000` = 50 shares).
4. Keep the custodial wallet funded with gas (a small amount of ETH on Base) so on-chain withdrawals succeed.
5. Use the dashboard to submit a `$2` buy, confirm the position, sell, and finally withdraw back to Phantom.

### Code map

- `src/app` — Next.js App Router pages and API routes.
- `src/components` — React UI components for connect, market, positions, withdraw.
- `src/lib` — Client-side utilities, API helpers, and React providers.
- `src/server` — Server-side modules: env parsing, session management, custody, trading.
- `src/vendors/limitless` — Type stubs and thin REST client for the Limitless API.
- `db/migrations` — SQL migrations for SQLite via `better-sqlite3`.

## Testing checklist

- [ ] Connect Phantom (EVM) wallet, sign login challenge.
- [ ] Custodial wallet record created in SQLite (verify via `limitless.db`).
- [ ] Market data loads from Limitless API.
- [ ] `$2` buy submits an order and records it in `orders` table.
- [ ] Position shows in UI, sell flow clears it.
- [ ] Withdraw flow transfers USDC on Base (requires funded custodial wallet).

## Notes & TODOs

- Add API error handling/mocking for local development if venue endpoints are unavailable.
- Harden session handling (CSRF protection, additional auth guardrails).
