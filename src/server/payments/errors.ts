export type PaymentErrorCode = "not_configured" | "invalid_params" | "provider_error" | "timeout";

export interface PaymentErrorDetails {
  status?: number;
  providerType?: string;
}

/** Typed error thrown by payment provider adapters for configuration, validation, or API failures. */
export class PaymentProviderError extends Error {
  readonly code: PaymentErrorCode;
  readonly details?: PaymentErrorDetails;

  constructor(code: PaymentErrorCode, message: string, details?: PaymentErrorDetails) {
    super(message);
    this.name = "PaymentProviderError";
    this.code = code;
    this.details = details;
  }
}
