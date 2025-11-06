import { z } from "zod";

const envSchema = z.object({
  BASE_RPC_URL: z.string().url().optional(),
  LIMITLESS_API_URL: z.string().default("https://api.limitless.exchange"),
  LIMITLESS_API_KEY: z.string().optional(),
  LIMITLESS_CHAIN_ID: z.coerce.number().int().default(8453),
  LIMITLESS_CLOB_CONTRACT: z.string().default("0xa4409D988CA2218d956BeEFD3874100F444f0DC3"),
  LIMITLESS_NEGRISK_CONTRACT: z.string().default("0x5a38afc17F7E97ad8d6C547ddb837E40B4aEDfC6"),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters long"),
  DEV_MASTER_KEY: z.string().min(32, "DEV_MASTER_KEY must be at least 32 characters long"),
  TARGET_MARKET_SLUG: z.string()
});

const parsed = envSchema.safeParse({
  BASE_RPC_URL: process.env.BASE_RPC_URL,
  LIMITLESS_API_URL: process.env.LIMITLESS_API_URL,
  LIMITLESS_API_KEY: process.env.LIMITLESS_API_KEY,
  LIMITLESS_CHAIN_ID: process.env.LIMITLESS_CHAIN_ID,
  LIMITLESS_CLOB_CONTRACT: process.env.LIMITLESS_CLOB_CONTRACT,
  LIMITLESS_NEGRISK_CONTRACT: process.env.LIMITLESS_NEGRISK_CONTRACT,
  SESSION_SECRET: process.env.SESSION_SECRET ?? "local-development-session-secret-placeholder".repeat(2).slice(0, 32),
  DEV_MASTER_KEY: process.env.DEV_MASTER_KEY ?? "local-development-master-key-placeholder-123456",
  TARGET_MARKET_SLUG: process.env.TARGET_MARKET_SLUG ?? ""
});

if (!parsed.success) {
  console.warn("[env] configuration issues:", parsed.error.flatten().fieldErrors);
}

export const env = parsed.success
  ? parsed.data
  : {
      BASE_RPC_URL: undefined,
      LIMITLESS_API_URL: "https://api.limitless.exchange",
      LIMITLESS_API_KEY: undefined,
      LIMITLESS_CHAIN_ID: 8453,
      LIMITLESS_CLOB_CONTRACT: "0xa4409D988CA2218d956BeEFD3874100F444f0DC3",
      LIMITLESS_NEGRISK_CONTRACT: "0x5a38afc17F7E97ad8d6C547ddb837E40B4aEDfC6",
      SESSION_SECRET: "local-development-session-secret-placeholder-1234567890",
      DEV_MASTER_KEY: "local-development-master-key-placeholder-123456",
      TARGET_MARKET_SLUG: process.env.TARGET_MARKET_SLUG ?? ""
    };
