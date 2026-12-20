import { describe, expect, it } from 'vitest';

import {
  buildHotelRows,
  hotelName,
  percent,
  promoPeriod,
} from '../loyalty-promos-utils';

describe('loyalty promo report helpers', () => {
  it('names the four 浮逸 hotels and falls back to the id', () => {
    expect(hotelName('fooyee-yizhong')).toBe('一中館');
    expect(hotelName('other-hotel')).toBe('other-hotel');
  });

  it('shows a dash instead of dividing by zero', () => {
    expect(percent(1, 4)).toBe('25%');
    expect(percent(0, 0)).toBe('—');
  });

  it('sorts hotels by claims, then revenue', () => {
    const rows = buildHotelRows({
      byHotel: {
        'fooyee-tcstation': {
          arrivedOrders: 1,
          arrivedRevenue: 690,
          claimed: 3,
        },
        'fooyee-wenxinzq': {
          arrivedOrders: 2,
          arrivedRevenue: 1580,
          claimed: 0,
        },
        'fooyee-yizhong': {
          arrivedOrders: 3,
          arrivedRevenue: 2070,
          claimed: 3,
        },
      },
    } as never);
    expect(rows.map((r) => r.hotelId)).toEqual([
      'fooyee-yizhong',
      'fooyee-tcstation',
      'fooyee-wenxinzq',
    ]);
    expect(rows[0]?.hotelName).toBe('一中館');
  });

  it('describes the promo period in Taipei dates', () => {
    expect(promoPeriod(null, null)).toBe('不限期間');
    expect(promoPeriod('2026-12-20T16:30:00.000Z', null)).toBe(
      '2026/12/21 ～ 不限',
    );
  });
});
