import { env } from "@/server/core/env";
import {
  LimitlessCreateOrderRequest,
  LimitlessCreateOrderResponse,
  LimitlessLockedBalanceResponse,
  LimitlessLoginResponse,
  LimitlessMarket,
  LimitlessOrderbook,
  LimitlessPortfolioPositions,
  LimitlessUserOrdersResponse
} from "@/vendors/limitless/types";

interface RequestOptions extends RequestInit {
  query?: Record<string, string | number | undefined>;
  raw?: boolean;
}

function normalizeBaseUrl(url: string) {
  if (!url) return "https://api.limitless.exchange";
  if (url.endsWith("/api-v1")) {
    return url.replace(/\/api-v1\/?$/, "");
  }
  return url.replace(/\/+$/, "");
}

function buildUrl(baseUrl: string, path: string, query?: Record<string, string | number | undefined>) {
  const url = new URL(path, `${baseUrl}/`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined) continue;
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

function extractCookie(header: string | null, name: string) {
  if (!header) return null;
  const parts = header.split(/,(?=[^;]+=[^;]+)/);
  const target = parts.find((part) => part.trim().startsWith(`${name}=`));
  if (!target) return null;
  return target.trim().split(";")[0];
}

export class LimitlessClient {
  private readonly baseUrl: string;

  constructor(baseUrl: string = env.LIMITLESS_API_URL) {
    this.baseUrl = normalizeBaseUrl(baseUrl);
  }

  private async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const url = buildUrl(this.baseUrl, path, options.query);
    const headers = new Headers(options.headers as HeadersInit | undefined);
    if (!headers.has("accept")) {
      headers.set("accept", "application/json");
    }

    const response = await fetch(url, {
      ...options,
      headers
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Limitless request failed (${response.status}): ${text}`);
    }

    if (options.raw) {
      return response as unknown as T;
    }

    if (response.status === 204) {
      return undefined as unknown as T;
    }

    const text = await response.text();
    return (text ? (JSON.parse(text) as T) : (undefined as unknown as T));
  }

  async getSigningMessage(): Promise<string> {
    const response = await this.request<Response>("/auth/signing-message", { raw: true });
    return response.text();
  }

  async login(input: { address: string; signingMessageHex: string; signature: string; client?: "eoa" | "etherspot" | "base" }) {
    const response = await this.request<Response>("/auth/login", {
      method: "POST",
      raw: true,
      headers: {
        "x-account": input.address,
        "x-signing-message": input.signingMessageHex,
        "x-signature": input.signature,
        "content-type": "application/json",
        accept: "application/json"
      },
      body: JSON.stringify({ client: input.client ?? "eoa" })
    });

    const cookie = extractCookie(response.headers.get("set-cookie"), "limitless_session");
    if (!cookie) {
      throw new Error("Limitless login succeeded but session cookie was missing");
    }

    const payload = (await response.json()) as LimitlessLoginResponse;
    return {
      cookie,
      profile: payload
    };
  }

  getMarket(slug: string) {
    return this.request<LimitlessMarket>(`/markets/${slug}`);
  }

  getOrderbook(slug: string) {
    return this.request<LimitlessOrderbook>(`/markets/${slug}/orderbook`);
  }

  createOrder(payload: LimitlessCreateOrderRequest, sessionCookie: string) {
    return this.request<LimitlessCreateOrderResponse>("/orders", {
      method: "POST",
      headers: {
        cookie: sessionCookie,
        "content-type": "application/json",
        accept: "application/json"
      },
      body: JSON.stringify(payload)
    });
  }

  getUserOrders(slug: string, sessionCookie: string) {
    return this.request<LimitlessUserOrdersResponse>(`/markets/${slug}/user-orders`, {
      headers: {
        cookie: sessionCookie
      }
    });
  }

  getPortfolioPositions(sessionCookie: string) {
    return this.request<LimitlessPortfolioPositions>("/portfolio/positions", {
      headers: {
        cookie: sessionCookie
      }
    });
  }

  getLockedBalance(slug: string, sessionCookie: string) {
    return this.request<LimitlessLockedBalanceResponse>(`/markets/${slug}/locked-balance`, {
      headers: {
        cookie: sessionCookie
      }
    });
  }
}

export const limitlessClient = new LimitlessClient();
