# 1 Nov Update

- Environment configured for Base mainnet with Alchemy endpoint.
- Added wallet selector on market panel to choose custodial or Phantom wallet for $2 buys.
- Implemented Phantom flow: server prepares order, switches Phantom to Base chain, user signs login + EIP-712 payload, server submits signed order via new `/api/limitless/order/buy/prepare` and `/submit` routes.
- Order payload now uses 18-decimal amounts, EIP-712 `signatureType = 2`, and produces matching Limitless signatures.
- Expanded error handling to bubble actual Limitless responses to the client.
- Outstanding: backend still returning `500` during buy attempts (check server logs / response body for precise Limitless error). Further investigation required after next test session.
