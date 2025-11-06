export function normalizeErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === "string") {
    return error;
  }
  return "Unknown error";
}

export function mapErrorToHttp(error: unknown, defaultStatus = 500) {
  let status = defaultStatus;
  let message = normalizeErrorMessage(error);

  if (message.startsWith("Limitless request failed")) {
    const match = message.match(/\((\d{3})\):\s*([\s\S]*)$/);
    if (match) {
      status = Number.parseInt(match[1], 10);
      const body = match[2];
      try {
        const parsed = JSON.parse(body);
        if (typeof parsed === "string") {
          message = parsed;
        } else if (Array.isArray(parsed)) {
          message = parsed.map((item) => (typeof item === "string" ? item : JSON.stringify(item))).join(", ");
        } else if (parsed && typeof parsed === "object") {
          const rawMessage = (parsed as Record<string, unknown>).message;
          if (typeof rawMessage === "string") {
            message = rawMessage;
          } else if (Array.isArray(rawMessage)) {
            message = rawMessage
              .map((item) => {
                if (!item || typeof item !== "object") {
                  return typeof item === "string" ? item : JSON.stringify(item);
                }
                const field = "field" in item ? (item.field as string) : undefined;
                const inner = "message" in item ? item.message : undefined;
                const value =
                  typeof inner === "string" && inner.trim().length > 0
                    ? inner
                    : JSON.stringify(item);
                return field ? `${field}: ${value}` : value;
              })
              .join(", ");
          } else {
            message = JSON.stringify(parsed);
          }
        } else {
          message = body;
        }
      } catch {
        message = body;
      }
    }
  } else if (message.includes("BASE_RPC_URL not configured")) {
    status = 500;
  }

  const trimmed = typeof message === "string" ? message.trim() : "";
  if (!trimmed || trimmed.toLowerCase() === "unknown error") {
    message = status >= 500 ? "Internal server error" : "Unexpected response from Limitless";
  }

  if (status < 400 || status > 599) {
    status = defaultStatus;
  }

  return { status, message };
}
