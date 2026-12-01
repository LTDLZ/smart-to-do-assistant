/**
 * Strict integer parse. Returns `null` for a blank value and `NaN` for anything
 * that is not a whole number. Unlike `Number()`, it rejects "0x10" and "1e3".
 */
export function parseInteger(value) {
  if (value === null || value === undefined) return null;

  const raw = typeof value === 'number' ? value : String(value).trim();
  if (raw === '') return null;
  if (!/^[+-]?\d+$/.test(String(raw))) return NaN;

  return Number(raw);
}

/** True when `value` is a real calendar date in `YYYY-MM-DD` form. */
export function isIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
