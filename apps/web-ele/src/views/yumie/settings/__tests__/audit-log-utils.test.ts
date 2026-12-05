import { describe, expect, it } from 'vitest';

import {
  actorLabel,
  detailLines,
  matchesKeyword,
  shortDevice,
  targetLabel,
} from '../audit-log-utils';

const row = {
  action: '後台代訂',
  actorType: 'staff' as const,
  at: '2026-12-05T11:09:00.000Z',
  detail: { checkInDate: '2026-12-06', guestPhone: '0963***930', planId: 'p1' },
  email: 'yh@example.com',
  hotelId: 'h1',
  httpStatus: 200,
  id: 'a1',
  ip: '61.222.134.23',
  message: null,
  method: 'POST',
  name: '浮逸旅館-永和館',
  path: '/orders/admin',
  planName: '休息8小時 | 標準雙人房',
  result: { id: 'taXjx', qkNumber: 43_788 },
  rule: 'admin',
  success: true,
  target: '訂單',
  targetId: null,
  uid: 'u1',
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
};

describe('audit-log-utils', () => {
  it('裝置縮寫', () => {
    expect(shortDevice(row.userAgent)).toBe('Windows · Chrome');
    expect(
      shortDevice(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1',
      ),
    ).toBe('iPhone · Safari');
    expect(shortDevice('')).toBe('—');
  });
  it('帳號顯示', () => {
    expect(actorLabel(row)).toBe('浮逸旅館-永和館（yh@example.com）');
    expect(actorLabel({ email: null, name: null, uid: 'u9' })).toBe('u9');
  });
  it('對象：代訂顯示專案名稱與新訂單編號', () => {
    expect(targetLabel(row)).toBe('訂單 休息8小時 | 標準雙人房 #43788');
    expect(
      targetLabel({
        planName: null,
        result: null,
        target: '專案',
        targetId: 'p2',
      }),
    ).toBe('專案 p2');
  });
  it('內容逐行、欄位中文', () => {
    expect(detailLines(row.detail)).toEqual([
      '入住日（checkInDate）：2026-12-06',
      '客人電話（guestPhone）：0963***930',
      '專案（planId）：p1',
    ]);
    expect(detailLines(row.detail, 1)).toEqual([
      '入住日（checkInDate）：2026-12-06',
      '…還有 2 項',
    ]);
    expect(detailLines(null)).toEqual([]);
    expect(detailLines('{"a":1…（已截短）')).toEqual(['{"a":1…（已截短）']);
  });
  it('關鍵字搜尋', () => {
    expect(matchesKeyword(row, '43788')).toBe(true);
    expect(matchesKeyword(row, '永和館')).toBe(true);
    expect(matchesKeyword(row, '標準雙人房')).toBe(true);
    expect(matchesKeyword(row, '刪除')).toBe(false);
    expect(matchesKeyword(row, '  ')).toBe(true);
  });
});
