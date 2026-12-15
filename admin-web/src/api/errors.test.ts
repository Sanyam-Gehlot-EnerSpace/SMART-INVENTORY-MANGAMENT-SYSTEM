import { describe, expect, it } from 'vitest';
import { ApiError, extractFieldErrors } from './errors';

describe('extractFieldErrors', () => {
  it('maps server validation details entries onto field names', () => {
    const err = new ApiError({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Validation failed',
      details: [
        { field: 'sku', message: 'SKU already exists' },
        { field: 'lines.0.qty', message: 'Maximum 3 decimal places allowed' },
        { message: 'Missing field ignored' },
      ],
    });

    expect(extractFieldErrors(err)).toEqual({
      sku: 'SKU already exists',
      'lines.0.qty': 'Maximum 3 decimal places allowed',
    });
  });

  it('returns an empty map for non-ApiError values', () => {
    expect(extractFieldErrors(new Error('boom'))).toEqual({});
    expect(extractFieldErrors(null)).toEqual({});
  });
});
