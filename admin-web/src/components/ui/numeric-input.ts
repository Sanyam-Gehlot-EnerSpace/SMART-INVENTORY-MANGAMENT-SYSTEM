import type { ClipboardEvent, KeyboardEvent } from 'react';

export const MAX_MONEY_AMOUNT = 99_999_999.99;
export const MAX_STOCK_QTY = 1_000_000;

const POSITIVE_TYPING_REGEX = /^\d*\.?\d*$/;
const SIGNED_TYPING_REGEX = /^-?\d*\.?\d*$/;

const MONEY_STRICT_REGEX = /^(0|[1-9]\d*)(\.\d{1,2})?$/;
const QTY_STRICT_REGEX = /^(0|[1-9]\d*)(\.\d{1,3})?$/;
const SIGNED_QTY_STRICT_REGEX = /^-?(0|[1-9]\d*)(\.\d{1,3})?$/;

export function handleNumericKeyDown(
  e: KeyboardEvent<HTMLInputElement>,
  options: { allowNegative?: boolean } = {},
) {
  if (
    e.key === 'e' ||
    e.key === 'E' ||
    e.key === '+' ||
    (!options.allowNegative && e.key === '-')
  ) {
    e.preventDefault();
  }
}

export function handleNumericPaste(
  e: ClipboardEvent<HTMLInputElement>,
  options: { allowNegative?: boolean; maxDecimals?: number } = {},
) {
  const pasted = e.clipboardData.getData('text').trim();
  const maxDecimals = options.maxDecimals ?? 3;
  const pattern = options.allowNegative
    ? new RegExp(`^-?\\d+(\\.\\d{0,${maxDecimals}})?$`)
    : new RegExp(`^\\d+(\\.\\d{0,${maxDecimals}})?$`);
  if (!pattern.test(pasted)) {
    e.preventDefault();
  }
}

export function acceptNumericChange(
  next: string,
  options: { allowNegative?: boolean; maxDecimals?: number } = {},
): string | null {
  if (next === '') return '';
  if (/[eE+\s]/.test(next)) return null;
  if (!options.allowNegative && next.includes('-')) return null;

  const typingRegex = options.allowNegative ? SIGNED_TYPING_REGEX : POSITIVE_TYPING_REGEX;
  if (!typingRegex.test(next)) return null;

  const dotIdx = next.indexOf('.');
  const maxDecimals = options.maxDecimals ?? 3;
  if (dotIdx !== -1 && next.length - dotIdx - 1 > maxDecimals) {
    return null;
  }
  return next;
}

export function validateMoneyString(
  raw: string,
  label: string,
): { error?: string; numeric?: number } {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return {};
  }
  if (!MONEY_STRICT_REGEX.test(trimmed)) {
    return {
      error: `${label} must be a non-negative amount with up to 2 decimal places.`,
    };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num > MAX_MONEY_AMOUNT) {
    return {
      error: `${label} must not exceed 99,999,999.99.`,
    };
  }
  return { numeric: num };
}

export function validateQuantityString(
  raw: string,
  label: string,
  options: { allowZero?: boolean; required?: boolean; allowNegative?: boolean } = {},
): { error?: string; numeric?: number } {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return options.required ? { error: `${label} is required.` } : {};
  }
  const regex = options.allowNegative ? SIGNED_QTY_STRICT_REGEX : QTY_STRICT_REGEX;
  if (!regex.test(trimmed)) {
    return {
      error: `${label} must be a valid number with at most 3 decimals.`,
    };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    return { error: `${label} must be a valid number.` };
  }
  if (options.allowNegative) {
    if (num === 0) {
      return { error: `${label} cannot be zero.` };
    }
    if (Math.abs(num) > MAX_STOCK_QTY) {
      return { error: `${label} must be between -1,000,000 and 1,000,000.` };
    }
    return { numeric: num };
  }
  if (!options.allowZero && num <= 0) {
    return { error: `${label} must be greater than 0.` };
  }
  if (options.allowZero && num < 0) {
    return { error: `${label} must be 0 or greater.` };
  }
  if (num > MAX_STOCK_QTY) {
    return { error: `${label} must not exceed 1,000,000.` };
  }
  return { numeric: num };
}
