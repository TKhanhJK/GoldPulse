import { describe, it, expect } from 'vitest';
import { NextRequest } from 'next/server';
import {
  isValidEmail,
  isValidGoldSymbol,
  parseTargetPrice,
  parsePositiveIntParam,
} from '../lib/validators';
import { GET as getForecastRoute } from '../app/api/forecast/route';
import { GET as getNewsRoute } from '../app/api/news/route';

describe('P1 Input Validators & API Query Validation Tests', () => {
  it('1. isValidEmail kiểm tra chặt chẽ định dạng email', () => {
    expect(isValidEmail('investor@goldpulse.vn')).toBe(true);
    expect(isValidEmail('user.name+tag@sub.domain.com')).toBe(true);
    expect(isValidEmail('invalid@')).toBe(false);
    expect(isValidEmail('invalid@domain')).toBe(false);
    expect(isValidEmail('not-an-email')).toBe(false);
    expect(isValidEmail('')).toBe(false);
    expect(isValidEmail(null)).toBe(false);
  });

  it('2. isValidGoldSymbol và parseTargetPrice từ chối giá trị bất hợp lệ (NaN, âm, quá lớn)', () => {
    expect(isValidGoldSymbol('SJC_1L')).toBe(true);
    expect(isValidGoldSymbol('PNJ_24K')).toBe(true);
    expect(isValidGoldSymbol('sjc-invalid')).toBe(false);
    expect(isValidGoldSymbol('<script>')).toBe(false);

    expect(parseTargetPrice(88.55)).toBe(88.55);
    expect(parseTargetPrice('89.126')).toBe(89.13);
    expect(parseTargetPrice(0)).toBeNull();
    expect(parseTargetPrice(-10)).toBeNull();
    expect(parseTargetPrice(Number.NaN)).toBeNull();
    expect(parseTargetPrice(Number.POSITIVE_INFINITY)).toBeNull();
    expect(parseTargetPrice('abc')).toBeNull();
  });

  it('3. parsePositiveIntParam xử lý đúng mặc định, clamp biên và từ chối NaN', () => {
    expect(parsePositiveIntParam(null, 5)).toEqual({ ok: true, value: 5 });
    expect(parsePositiveIntParam('7', 5, { min: 3, max: 14 })).toEqual({ ok: true, value: 7 });
    expect(parsePositiveIntParam('99', 5, { min: 3, max: 14 })).toEqual({ ok: true, value: 14 });
    expect(parsePositiveIntParam('abc', 5, { fieldName: 'days' }).ok).toBe(false);
    expect(parsePositiveIntParam('-2', 5, { fieldName: 'days' }).ok).toBe(false);
    expect(parsePositiveIntParam('5abc', 5, { fieldName: 'days' }).ok).toBe(false);
  });

  it('4. GET /api/forecast trả 400 khi days là NaN hoặc symbol không hợp lệ', async () => {
    const badDaysRes = await getForecastRoute(new NextRequest('http://localhost:3000/api/forecast?symbol=SJC_1L&days=abc'));
    expect(badDaysRes.status).toBe(400);

    const badSymRes = await getForecastRoute(new NextRequest('http://localhost:3000/api/forecast?symbol=bad!sym&days=5'));
    expect(badSymRes.status).toBe(400);
  });

  it('5. GET /api/news trả 400 khi page hoặc limit là NaN', async () => {
    const badPageRes = await getNewsRoute(new NextRequest('http://localhost:3000/api/news?page=abc&limit=6'));
    expect(badPageRes.status).toBe(400);

    const badLimitRes = await getNewsRoute(new NextRequest('http://localhost:3000/api/news?page=1&limit=xyz'));
    expect(badLimitRes.status).toBe(400);
  });
});
