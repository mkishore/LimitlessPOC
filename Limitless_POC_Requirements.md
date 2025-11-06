# Limitless Trading — POC Requirements (Phantom connect, custodial wallet, $2 trade, sell, withdraw)

**Source of truth:** Limitless API reference UI — https://api.limitless.exchange/api-v1  
**Venue UI (target market):** https://limitless.exchange/advanced/cat/economy?rv=Y9420XW9ON&market=will-trump-be-impeached-in-2025-1749202269972

> Goal: Ship a minimal end‑to‑end demo that lets a user connect Phantom, spins up a **custodial EOA on Base** (for execution), buys **$2** of a chosen outcome on the target Limitless market, shows the position with a **Sell** button, sells it, and finally **withdraws USDC** from the custodial EOA back to the user’s Phantom address.

---

## 0) Assumptions & notes (confirm/update during implementation)

- Limitless runs on **Base (EVM)** with a **CLOB**; trading uses EIP‑712 signed orders and/or API‑key auth. The public docs UI is at `https://api.limitless.exchange/api-v1` (Scalar). We will **discover** the actual OpenAPI JSON and endpoints at build time.
- **Phantom** supports EVM networks (including Base) and Solana. For this POC, we’ll use Phantom **EVM** for login/UX only; orders will be placed from the **custodial EOA** created server‑side.
- Funds used for trading live in the custodial EOA (USDC on Base). The “Withdraw to Phantom” step is an **on‑chain transfer** from custodial → user’s Phantom EVM address.
- Order size is **$2 notional**. If the API only accepts *size in shares*, we compute `shares = floor( (2 USDC) / price )` (at time of click) and submit that many shares (or send a market order notional if supported).
- Compliance: This is a developer POC. Gate access with a feature flag and **block unsupported jurisdictions**.

---

## 1) System architecture (POC)

**Frontend (Next.js/React)**
- Wallet connect: Phantom (EVM) via `window.ethereum` (injected) or WalletConnect fallback.
- Views:
  - Connect → shows connected Phantom address.
  - Market card (target market only): price, order form (`amountUSD = 2` hard‑coded), **Buy** button.
  - “My Position” panel: outcome, avg price, shares, est. P&L, **Sell** button.
  - “Withdraw” panel: custodial → Phantom.
- Calls backend REST routes for: get market, place order, fetch positions, sell order, withdraw, custodial address fetch.

**Backend (Node/Express or Next API routes)**
- **Custodial wallet service**: generate & store an **EOA per user** (Base chain) — keep private key encrypted at rest (e.g., AES‑GCM with KMS‑managed data key). Expose `POST /custody/address` and `POST /custody/withdraw`.
- **Limitless client**: wraps REST endpoints from the discovered OpenAPI (`/markets`, `/orderbook`, `/orders`, `/positions`, `/balances`, auth). Handles **EIP‑712 signing** (if required) using the custodial EOA key.
- **Trading controller**: translates UI actions into Limitless API requests; enforces notional sizing (2 USDC).
- **Store**: Postgres (or SQLite for POC) to persist user↔custody mapping, orders, fills, balances, and audit logs.

---

## 2) Data models (POC)

```sql
-- users
id uuid pk, phantom_evm_address text unique not null, created_at timestamptz

-- custody_wallets
user_id uuid fk -> users(id), custodial_address text unique, encrypted_privkey bytea, created_at timestamptz

-- orders
id uuid pk, user_id uuid, market_id text, outcome_id text, side text, price numeric, size numeric,
notional_usdc numeric, status text, ext_order_id text, created_at timestamptz

-- fills
id uuid pk, order_id uuid, trade_ts timestamptz, price numeric, size numeric, notional_usdc numeric

-- balances (snapshot or latest only for POC)
user_id uuid, usdc numeric, updated_at timestamptz
```

---

## 3) API surface (backend)

```
POST /api/auth/phantom/nonce               -> { nonce }            # optional if you want offchain challenge
POST /api/auth/phantom/verify              -> { address, sig }     # sets session user

POST /api/custody/address                  -> { custodialAddress } # create if missing
POST /api/custody/withdraw                 -> { amountUSDC }       # send USDC to user's Phantom address

GET  /api/limitless/market                 -> market summary (id, outcomes, best prices) for the target slug
POST /api/limitless/order/buy              -> buys $2 notional for selected outcome
POST /api/limitless/order/sell             -> sells full (or specified) position
GET  /api/limitless/positions              -> open position summary for the target market
GET  /api/limitless/balances               -> custodial balances (USDC)
```

---

## 4) Limitless integration (discovery → typed client)

1. **Discover OpenAPI JSON** behind Scalar (`/api-v1`), try:
   - `/api-v1/openapi.json`
   - `/api-v1/openapi.yaml`
   - `/api-v1?format=json`
   - If HTML only, parse embedded JSON blob.
2. Generate types and client:
   ```bash
   npx openapi-typescript limitless-openapi.json -o src/vendors/limitless/schema.d.ts
   ```
   ```ts
   import createClient from "openapi-fetch";
   import type { paths } from "./schema";
   export const limitless = createClient<paths>({ baseUrl: "https://api.limitless.exchange" });
   ```

**Endpoints to locate in the schema** (names are indicative; update to actual):
- `GET /api-v1/markets` or `/markets/{id}`  → get market + outcomes
- `GET /api-v1/orderbook` or `/markets/{id}/orderbook` → best bid/ask
- `POST /api-v1/orders` (or `/trade`) → **place order**
- `GET  /api-v1/positions` or `/accounts/{addr}/positions`
- `GET  /api-v1/balances`

**Auth/security schemes:**
- API key header (e.g., `x-api-key`) **or** EIP‑712 order signing flow with session/bearer.
- If EIP‑712: build an `ethers` signer from the **custodial key**, sign Order struct, then POST order + signature.

---

## 5) Order sizing ($2 notional)

- Fetch best **ask** (for BUY) or best **bid** (for SELL) from orderbook.
- Compute `shares = max(1, floor( (2.00 - feeBuffer) / price ))`.
- If the API supports **market orders** or **notional orders**, prefer that path to avoid partial size issues.
- Store intended notional and actual executed size/avg price from the response/fill events.

---

## 6) E2E flow

### A) Connect + provision custody
1. User clicks **Connect Phantom** → get `user.phantom_evm_address`.
2. Backend: `POST /api/custody/address` creates custodial EOA if not exists; return `custodialAddress`.
3. (Optional) Display QR/instructions to **deposit** USDC to custodial EOA; for POC you can preload a small amount.

### B) Buy $2
1. Frontend calls `GET /api/limitless/market` → shows outcomes & top‑of‑book.
2. User clicks **Buy $2** on chosen outcome.
3. Backend:
   - Fetch fresh price.
   - Compute shares (or set notional param).
   - **Sign** and `POST /orders` with custodial signer (or API‑key).
   - Persist order, poll `fills` or check response; return filled size/price (or working order id).

### C) Show position + Sell
1. `GET /api/limitless/positions` aggregates per outcome; show size, avg price, est. P&L.
2. User clicks **Sell** → backend submits **sell** for current position size (or a limit at best bid).
3. On success, balances update (USDC credited to custodial EOA).

### D) Withdraw to Phantom
1. User sets amount (or “Withdraw all”).  
2. Backend `POST /api/custody/withdraw { amountUSDC }` → send **USDC (Base)** from custodial EOA to `phantom_evm_address` via ERC‑20 transfer.  
3. Return tx hash; show explorer link.

---

## 7) Security & key management (POC‑level)

- Encrypt custodial private keys at rest (AES‑256‑GCM). Master key from **KMS** or .env in dev only.
- Never expose custodial keys to frontend.
- Add **rate limits** on trading routes; log every request/response (mask secrets).  
- Feature flag `LIMITLESS_TRADING_ENABLED=false` by default in non‑dev.

---

## 8) UI contract (minimal)

- **Header**: Connect Phantom (EVM), connected badge, USDC (custodial) balance.
- **Market card**: Title, outcomes, best bid/ask, Buy $2 button (disabled if insufficient balance).
- **My Position**: outcome, size, avg price, est. P&L, **Sell** button.
- **Withdraw**: input `amountUSDC`, button “Withdraw to Phantom”, show tx hash link.

---

## 9) Implementation snippets (TypeScript)

> Replace endpoint paths/fields with those discovered from the OpenAPI.

**Custodial wallet (server)**
```ts
import { Wallet, ethers } from "ethers";
import { encrypt, decrypt } from "./kms";

export async function getOrCreateCustody(userId: string) {
  const row = await db.oneOrNone("select * from custody_wallets where user_id=$1", [userId]);
  if (row) return row.custodial_address;
  const wallet = Wallet.createRandom(); // Base chain uses same EVM key
  const enc = await encrypt(wallet.privateKey);
  await db.none("insert into custody_wallets(user_id,custodial_address,encrypted_privkey) values($1,$2,$3)",
    [userId, wallet.address, enc]);
  return wallet.address;
}
```

**Place order (server)**
```ts
type BuyReq = { marketId: string; outcomeId: string; notionalUSDC: number }; // 2.00
export async function buyTwoDollars(userId: string, req: BuyReq) {
  const { address, privkey } = await loadCustody(userId);
  const signer = new ethers.Wallet(privkey);

  // 1) price discovery
  const ob = await limitless.GET("/api-v1/markets/{id}/orderbook", { params: { path: { id: req.marketId }}});
  const bestAsk = Number(ob.data?.[req.outcomeId]?.asks?.[0]?.px);
  if (!bestAsk) throw new Error("No liquidity");

  // 2) compute shares
  const shares = Math.max(1, Math.floor((req.notionalUSDC - 0.01) / bestAsk));

  // 3) build & sign order (EIP-712 or send as body if API-key flow)
  const order = { marketId: req.marketId, outcomeId: req.outcomeId, side: "BUY", price: bestAsk, size: shares, salt: Date.now() };
  const { signature, body } = await signOrderEip712(signer, order);

  // 4) submit
  const res = await limitless.POST("/api-v1/orders", { body: { order: body, signature } });
  return res.data; // capture ext order id / fills
}
```

**Withdraw USDC (server)**
```ts
import erc20 from "@openzeppelin/contracts/build/contracts/ERC20.json";
const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"; // Base USDC

export async function withdrawToPhantom(userId: string, amount: string) {
  const { address, privkey } = await loadCustody(userId);
  const provider = new ethers.JsonRpcProvider(process.env.BASE_RPC!);
  const signer = new ethers.Wallet(privkey, provider);
  const token = new ethers.Contract(USDC_BASE, erc20.abi, signer);
  const to = await getUserPhantomEvmAddress(userId);
  const decimals = await token.decimals();
  const tx = await token.transfer(to, ethers.parseUnits(amount, decimals));
  return { hash: tx.hash };
}
```

---

## 10) Testing checklist

- [ ] Connect Phantom (EVM) → user session established
- [ ] Custody address created & persisted
- [ ] Balance check shows USDC in custody
- [ ] Buy $2 → order accepted; position appears
- [ ] Sell → position closes; USDC increases
- [ ] Withdraw → tx confirmed on Base; Phantom receives USDC

---

## 11) Env & config

```
BASE_RPC=…                # Base RPC (Alchemy/Blast)
SESSION_SECRET=…
DB_URL=postgres://…
KMS_KEY_ID=…              # or DEV_MASTER_KEY for local
LIMITLESS_API_KEY=…       # if API-key auth path exists
LIMITLESS_TRADING_ENABLED=true
TARGET_MARKET_SLUG=will-trump-be-impeached-in-2025-1749202269972
```

---

## 12) Risks & fallbacks

- If Limitless **trading** endpoints require partner access, implement **read‑only** first. Mock the trade response in dev until credentials arrive.
- If EIP‑712 types differ from the example, generate types from OpenAPI or ask the venue for the `domain/types/message` exactly.
- Liquidity may be thin; allow partial fills and adjust notional logic.

---

## 13) Deliverables

- `src/vendors/limitless/` (typed client, adapter, order signer)
- REST routes listed above
- Minimal Next.js UI (4 panels)
- `.env.example`, SQL migrations, and README
- Optional: Postman collection with placeholders
