import { AppError } from './errors.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^\+?[0-9][0-9\s\-().]{5,18}[0-9]$/;
const MAX_QUANTITY = 1_000_000;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export function assertUuid(value: unknown, field: string): string {
  if (!isUuid(value)) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} must be a valid UUID`, [
      { field, message: 'Must be a valid UUID' },
    ]);
  }
  return value.trim();
}

export function assertNonEmptyString(
  value: unknown,
  field: string,
  options: { minLength?: number; maxLength?: number; pattern?: RegExp; patternMessage?: string } = {},
): string {
  if (typeof value !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} must be a string`, [
      { field, message: 'Must be a string' },
    ]);
  }
  const trimmed = value.trim();
  const minLength = options.minLength ?? 1;
  const maxLength = options.maxLength ?? 255;

  if (trimmed.length < minLength) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} is too short`, [
      {
        field,
        message: minLength === 1 ? 'Cannot be empty or blank' : `Must be at least ${minLength} characters`,
      },
    ]);
  }
  if (trimmed.length > maxLength) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} exceeds max length`, [
      { field, message: `Must be at most ${maxLength} characters` },
    ]);
  }
  if (options.pattern && !options.pattern.test(trimmed)) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} has invalid format`, [
      { field, message: options.patternMessage ?? 'Invalid format' },
    ]);
  }
  return trimmed;
}

export function assertOptionalString(
  value: unknown,
  field: string,
  options: { maxLength?: number; pattern?: RegExp; patternMessage?: string } = {},
): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} must be a string`, [
      { field, message: 'Must be a string' },
    ]);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  const maxLength = options.maxLength ?? 1000;
  if (trimmed.length > maxLength) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} exceeds max length`, [
      { field, message: `Must be at most ${maxLength} characters` },
    ]);
  }
  if (options.pattern && !options.pattern.test(trimmed)) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} has invalid format`, [
      { field, message: options.patternMessage ?? 'Invalid format' },
    ]);
  }
  return trimmed;
}

export function assertEmail(value: unknown, field = 'email'): string {
  const trimmed = assertNonEmptyString(value, field, { maxLength: 160 }).toLowerCase();
  if (!EMAIL_REGEX.test(trimmed)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid email address', [
      { field, message: 'Must be a valid email address' },
    ]);
  }
  return trimmed;
}

export function assertOptionalPhone(value: unknown, field = 'phone'): string | undefined {
  const trimmed = assertOptionalString(value, field, { maxLength: 24 });
  if (trimmed === undefined) {
    return undefined;
  }
  if (!PHONE_REGEX.test(trimmed)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid phone number format', [
      { field, message: 'Must be 7-20 digits and valid phone characters' },
    ]);
  }
  return trimmed;
}

export function assertPasswordStrength(value: unknown, field = 'newPassword'): string {
  if (typeof value !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} must be a string`, [
      { field, message: 'Must be a string' },
    ]);
  }
  if (value.length < 8 || value.length > 128) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Password length must be between 8 and 128 characters', [
      { field, message: 'Must be between 8 and 128 characters' },
    ]);
  }
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Password must include both letters and numbers', [
      { field, message: 'Must contain at least one letter and one number' },
    ]);
  }
  return value;
}

export function assertQuantity(
  value: unknown,
  field: string,
  options: {
    positiveOnly?: boolean;
    nonZero?: boolean;
    min?: number;
    max?: number;
  } = {},
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} must be a valid number`, [
      { field, message: 'Must be a valid number' },
    ]);
  }

  const max = options.max ?? MAX_QUANTITY;
  const scaled = value * 1000;
  if (Math.abs(scaled - Math.round(scaled)) > 1e-6) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} supports at most 3 decimal places`, [
      { field, message: 'Maximum 3 decimal places allowed' },
    ]);
  }

  if (options.positiveOnly && value <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} must be greater than 0`, [
      { field, message: 'Must be greater than 0' },
    ]);
  }

  if (options.nonZero && value === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} cannot be zero`, [
      { field, message: 'Must be non-zero' },
    ]);
  }

  if (options.min !== undefined && value < options.min) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} must be at least ${options.min}`, [
      { field, message: `Must be at least ${options.min}` },
    ]);
  }

  if (Math.abs(value) > max) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} exceeds maximum allowed quantity (${max})`, [
      { field, message: `Must not exceed ${max}` },
    ]);
  }

  return Math.round(scaled) / 1000;
}

export function assertHttpUrl(value: unknown, field: string): string | undefined {
  const trimmed = assertOptionalString(value, field, { maxLength: 500 });
  if (trimmed === undefined) {
    return undefined;
  }
  if (trimmed.startsWith('/uploads/') && !trimmed.includes('..')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('unsupported scheme');
    }
    return trimmed;
  } catch {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} must be a valid http(s) URL or upload path`, [
      { field, message: 'Must be a valid http://, https://, or /uploads/ URL' },
    ]);
  }
}

export function assertUrlList(
  value: unknown,
  field = 'photoUrls',
  maxCount = 10,
): string[] {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} must be an array`, [
      { field, message: 'Must be a list of URLs' },
    ]);
  }
  if (value.length > maxCount) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field} exceeds max limit of ${maxCount}`, [
      { field, message: `Maximum ${maxCount} attachments allowed` },
    ]);
  }
  return value.map((entry, idx) => {
    const url = assertHttpUrl(entry, `${field}.${idx}`);
    if (!url) {
      throw new AppError(400, 'VALIDATION_ERROR', `${field}.${idx} cannot be empty`, [
        { field: `${field}.${idx}`, message: 'Must be a valid URL' },
      ]);
    }
    return url;
  });
}

export function assertStockLines<T extends { itemId: string; qty: number; binId?: string }>(
  lines: T[],
  options: { maxLines?: number } = {},
): T[] {
  if (!Array.isArray(lines) || lines.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'At least one stock line is required', [
      { field: 'lines', message: 'At least one line is required' },
    ]);
  }
  const maxLines = options.maxLines ?? 200;
  if (lines.length > maxLines) {
    throw new AppError(400, 'VALIDATION_ERROR', `Too many stock lines (max ${maxLines})`, [
      { field: 'lines', message: `Maximum ${maxLines} lines allowed per request` },
    ]);
  }
  return lines.map((line, i) => ({
    ...line,
    itemId: assertUuid(line.itemId, `lines.${i}.itemId`),
    qty: assertQuantity(line.qty, `lines.${i}.qty`, { positiveOnly: true }),
    ...(line.binId !== undefined ? { binId: assertUuid(line.binId, `lines.${i}.binId`) } : {}),
  }));
}

export function assertDateRange(from?: string, to?: string): { from?: Date; to?: Date } {
  let fromDate: Date | undefined;
  let toDate: Date | undefined;

  if (from) {
    fromDate = new Date(from);
    if (Number.isNaN(fromDate.getTime())) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid from date', [
        { field: 'from', message: 'Must be a valid ISO date' },
      ]);
    }
  }

  if (to) {
    toDate = new Date(to);
    if (Number.isNaN(toDate.getTime())) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid to date', [
        { field: 'to', message: 'Must be a valid ISO date' },
      ]);
    }
  }

  if (fromDate && toDate && fromDate > toDate) {
    throw new AppError(400, 'VALIDATION_ERROR', 'from date cannot be after to date', [
      { field: 'from', message: 'Start date must be before or equal to end date' },
    ]);
  }

  return { from: fromDate, to: toDate };
}
