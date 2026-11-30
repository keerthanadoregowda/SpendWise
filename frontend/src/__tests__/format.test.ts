import { describe, expect, it } from 'vitest';
import { formatDate, formatMoney, formatMonth, num, toISODate } from '../lib/format';

describe('format utilities', () => {
  it('parses decimal strings safely', () => {
    expect(num('1234.50')).toBe(1234.5);
    expect(num(null)).toBe(0);
    expect(num('invalid')).toBe(0);
  });

  it('formats money in requested currency', () => {
    expect(formatMoney('1500.00', 'INR')).toContain('1,500.00');
    expect(formatMoney('250.50', 'USD')).toContain('$250.50');
  });

  it('formats local ISO dates and month strings', () => {
    expect(toISODate(new Date(2026, 10, 5))).toBe('2026-11-05');
    expect(formatDate('2026-11-05')).toContain('2026');
    expect(formatMonth('2026-11')).toContain('November');
  });
});
