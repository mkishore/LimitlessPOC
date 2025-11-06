import { integer, numeric, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    phantomAddress: text("phantom_address").notNull().unique(),
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`CURRENT_TIMESTAMP`).notNull()
  },
  (table) => ({
    phantomIdx: uniqueIndex("users_phantom_address_idx").on(table.phantomAddress)
  })
);

export const custodyWallets = sqliteTable(
  "custody_wallets",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    custodialAddress: text("custodial_address").notNull().unique(),
    encryptedPrivateKey: text("encrypted_privkey").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`CURRENT_TIMESTAMP`).notNull()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.userId] }),
    addressIdx: uniqueIndex("custody_wallets_address_idx").on(table.custodialAddress)
  })
);

export const orders = sqliteTable("orders", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  marketId: text("market_id").notNull(),
  outcomeId: text("outcome_id").notNull(),
  side: text("side").notNull(),
  price: numeric("price").notNull(),
  size: numeric("size").notNull(),
  notionalUsdc: numeric("notional_usdc").notNull(),
  status: text("status").notNull(),
  externalOrderId: text("ext_order_id"),
  createdAt: integer("created_at", { mode: "timestamp" }).default(sql`CURRENT_TIMESTAMP`).notNull()
});

export const fills = sqliteTable("fills", {
  id: text("id").primaryKey(),
  orderId: text("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  tradeTimestamp: integer("trade_ts").notNull(),
  price: numeric("price").notNull(),
  size: numeric("size").notNull(),
  notionalUsdc: numeric("notional_usdc").notNull()
});

export const balances = sqliteTable(
  "balances",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    usdc: numeric("usdc").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" }).default(sql`CURRENT_TIMESTAMP`).notNull()
  },
  (table) => ({
    pk: primaryKey({ columns: [table.userId] })
  })
);
