import { useCallback, useRef } from 'react';
import { createIdempotencyKey } from './client';

/**
 * Manages an Idempotency-Key for a form submission:
 * - Reuses the same key across retries after a timeout / network error (no server response).
 * - Rotates to a new key ONLY after the server rejected the request AND the form payload changed.
 * - Rotates after a successful submit via `resetKey()`.
 */
export function useIdempotencyKey(payloadSignature: string) {
  const keyRef = useRef<string>(createIdempotencyKey());
  const rejectedSignatureRef = useRef<string | null>(null);

  const getKey = useCallback((): string => {
    if (
      rejectedSignatureRef.current !== null &&
      rejectedSignatureRef.current !== payloadSignature
    ) {
      keyRef.current = createIdempotencyKey();
      rejectedSignatureRef.current = null;
    }
    return keyRef.current;
  }, [payloadSignature]);

  const markServerRejected = useCallback(() => {
    rejectedSignatureRef.current = payloadSignature;
  }, [payloadSignature]);

  const resetKey = useCallback(() => {
    keyRef.current = createIdempotencyKey();
    rejectedSignatureRef.current = null;
  }, []);

  return { getKey, markServerRejected, resetKey };
}
