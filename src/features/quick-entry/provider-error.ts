export class ProviderError extends Error {
  constructor(public readonly code: "CONFIG" | "AUTH" | "QUOTA" | "MODEL" | "TIMEOUT" | "UNAVAILABLE" | "MALFORMED", message: string) { super(message); }
}
