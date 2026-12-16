import type { components } from './schema';

export type ApiErrorCode = components['schemas']['ErrorCode'];
export type ApiErrorResponse = components['schemas']['ErrorResponse'];

const ERROR_MESSAGES: Record<ApiErrorCode, string> = {
  VALIDATION_ERROR: 'Please check the highlighted fields and try again.',
  UNAUTHENTICATED: 'Your session has expired. Please sign in again.',
  INVALID_CREDENTIALS: 'Invalid email/phone or password.',
  FORBIDDEN: 'You do not have permission to perform this action.',
  LOCATION_FORBIDDEN: 'You do not have access to this location.',
  PASSWORD_CHANGE_REQUIRED: 'You must change your password before continuing.',
  NOT_FOUND: 'The requested item or record could not be found.',
  DUPLICATE_BARCODE: 'This barcode is already assigned to another item.',
  DUPLICATE_SKU: 'This SKU is already in use.',
  DUPLICATE_EMAIL: 'An account with this email already exists.',
  DUPLICATE_PHONE: 'An account with this phone number already exists.',
  INVALID_STATE: 'This action cannot be performed in the current state.',
  INSUFFICIENT_STOCK: 'Available stock is insufficient for this operation.',
  REASON_REQUIRED: 'Please provide a reason for this action.',
  PHOTO_REQUIRED: 'A photo is required to complete this action.',
  SELF_APPROVAL: 'You cannot approve your own request.',
  ACCOUNT_LOCKED: 'Your account is locked due to repeated failed sign-in attempts.',
  RATE_LIMITED: 'Too many requests. Please wait a moment and try again.',
};

export function mapErrorCodeToMessage(code?: string, fallback?: string): string {
  const trimmed = fallback?.trim();
  if (code === 'INVALID_STATE' && trimmed) {
    return trimmed;
  }
  if (code && code in ERROR_MESSAGES) {
    return ERROR_MESSAGES[code as ApiErrorCode];
  }
  return trimmed || 'An unexpected error occurred. Please try again.';
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: ApiErrorCode;
  readonly details: Array<Record<string, unknown>>;

  constructor(params: {
    status: number;
    code?: ApiErrorCode;
    message?: string;
    details?: Array<Record<string, unknown>>;
  }) {
    super(mapErrorCodeToMessage(params.code, params.message));
    this.name = 'ApiError';
    this.status = params.status;
    this.code = params.code;
    this.details = params.details ?? [];
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function extractFieldErrors(error: unknown): Record<string, string> {
  if (!isApiError(error) || !Array.isArray(error.details)) {
    return {};
  }
  const map: Record<string, string> = {};
  for (const entry of error.details) {
    if (typeof entry !== 'object' || entry === null) continue;
    const field = entry.field;
    const message = entry.message;
    if (typeof field === 'string' && field.length > 0 && typeof message === 'string' && message.length > 0) {
      map[field] = message;
    }
  }
  return map;
}
