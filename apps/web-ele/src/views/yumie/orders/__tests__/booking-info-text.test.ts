import { describe, expect, it } from 'vitest';

import { bookingInfoText } from '../booking-info-text';

const order = {
  checkinDatetime: '2026-12-24T06:00:00.000Z',
  plan_name: '休息 3 小時',
  price: '1280',
  qkNumber: '01234',
  reservedMinutes: '180',
  statusCode: 0,
  verifyNumber: '056',
};

describe('bookingInfoText', () => {
  it('writes the whole message in Taipei time', () => {
    expect(
      bookingInfoText(order, {
        confirmScreenFooterMessage: '遲到不保留',
        hotelAddress: '新北市永和區中山路一段331號',
        hotelName: '浮逸飯店永和館 | 休息預約',
        hotelPhone: '02-3233-0100',
      }),
    ).toBe(
      [
        '【休息預約成功】',
        '旅館：浮逸飯店永和館',
        '日期：2026/12/24（四）',
        '時間：14:00～17:00（3 小時）',
        '方案：休息 3 小時',
        '金額：NT$ 1,280',
        '預約號碼：01234',
        '核銷碼：056',
        '',
        '地址：新北市永和區中山路一段331號',
        '電話：02-3233-0100',
        '',
        '遲到不保留',
      ].join('\n'),
    );
  });

  it('marks the next day and the member bonus', () => {
    const text = bookingInfoText({
      ...order,
      checkinDatetime: '2026-12-24T15:00:00.000Z',
      membershipBenefit: { applied: true, freeRestMinutes: 30 },
      reservedMinutes: '210',
    });
    expect(text).toContain('日期：2026/12/24（四）');
    expect(text).toContain('時間：23:00～隔天 02:30（3 小時 30 分鐘）');
    expect(text).toContain('會員優惠：已加送 30 分鐘');
  });

  it('leaves out lines without data', () => {
    expect(bookingInfoText({ qkNumber: '01234', statusCode: 0 }, null)).toBe(
      '【休息預約成功】\n預約號碼：01234',
    );
  });
});
