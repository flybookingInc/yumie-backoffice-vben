import { describe, expect, it } from 'vitest';

import {
  adName,
  buildAdRows,
  buildHotelRows,
  claimTime,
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

  it('names ad groups and sorts them by claims', () => {
    expect(adName('love_board')).toBe('Dcard 感情版');
    expect(adName('new_ad')).toBe('new_ad');
    const rows = buildAdRows({
      byAdContent: {
        '(沒有紀錄)': {
          arrivedOrders: 0,
          arrivedRevenue: 0,
          claimed: 1,
          usedClaimants: 0,
        },
        love_board: {
          arrivedOrders: 1,
          arrivedRevenue: 690,
          claimed: 2,
          usedClaimants: 1,
        },
      },
    } as never);
    expect(rows.map((r) => r.adName)).toEqual([
      'Dcard 感情版',
      '沒有紀錄（12/25 前領的）',
    ]);
    expect(buildAdRows({} as never)).toEqual([]);
  });

  it('shows claim time in Taiwan time', () => {
    expect(claimTime('2026-12-25T01:30:00.000Z')).toContain('09:30');
    expect(claimTime(null)).toBe('—');
  });
});
