import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useIdempotencyKey } from './use-idempotency-key';

describe('useIdempotencyKey', () => {
  it('reuses the same key on timeout/no-response retry even if re-rendered', () => {
    const { result, rerender } = renderHook(
      ({ sig }) => useIdempotencyKey(sig),
      { initialProps: { sig: 'item-1:10' } },
    );

    const firstKey = result.current.getKey();
    rerender({ sig: 'item-1:10' });
    expect(result.current.getKey()).toBe(firstKey);
  });

  it('rotates key only after server rejection AND form change', () => {
    const { result, rerender } = renderHook(
      ({ sig }) => useIdempotencyKey(sig),
      { initialProps: { sig: 'item-1:10' } },
    );

    const firstKey = result.current.getKey();
    result.current.markServerRejected();

    // Retrying unchanged form keeps the same key
    expect(result.current.getKey()).toBe(firstKey);

    // Changing the form after server rejection generates a new key
    rerender({ sig: 'item-1:12' });
    const secondKey = result.current.getKey();
    expect(secondKey).not.toBe(firstKey);

    // Subsequent calls with the new signature reuse secondKey
    expect(result.current.getKey()).toBe(secondKey);
  });

  it('generates a fresh key on resetKey()', () => {
    const { result } = renderHook(() => useIdempotencyKey('item-1:10'));
    const k1 = result.current.getKey();
    result.current.resetKey();
    const k2 = result.current.getKey();
    expect(k2).not.toBe(k1);
  });

  it('rotates key when actionSuffix (e.g. APPROVE -> REJECT) changes after rejection', () => {
    const { result } = renderHook(() => useIdempotencyKey('req-1:comment'));
    const approveKey = result.current.getKey('APPROVE');
    result.current.markServerRejected('APPROVE');
    expect(result.current.getKey('APPROVE')).toBe(approveKey);
    const rejectKey = result.current.getKey('REJECT');
    expect(rejectKey).not.toBe(approveKey);
  });
});
