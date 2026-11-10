export class ProviderError extends Error {
  constructor(public readonly code: "CONFIG" | "AUTH" | "QUOTA" | "RATE_LIMIT" | "MODEL" | "TIMEOUT" | "INCOMPLETE" | "UNAVAILABLE" | "MALFORMED", message: string) { super(message); }
}
