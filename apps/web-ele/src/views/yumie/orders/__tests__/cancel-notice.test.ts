import { describe, expect, it } from 'vitest';

import { cancelNotice } from '../cancel-notice';

describe('cancelNotice', () => {
  it('asks for a manual cancel when the PMS order was not canceled', () => {
    const notice = cancelNotice({
      message: '旅館系統的訂單沒有取消成功，請到旅館系統確認並人工取消訂單 R1',
      pmsId: 'R1',
      result: 'failed',
    });
    expect(notice.needsManualCancel).toBe(true);
    expect(notice.text).toContain('R1');
  });

  it('only says canceled for hotels without a PMS and for older backends', () => {
    expect(cancelNotice({ result: 'not_needed' })).toEqual({
      needsManualCancel: false,
      text: '訂單已取消',
    });
    expect(cancelNotice(undefined).text).toBe('訂單已取消');
  });

  it('confirms when both orders were canceled', () => {
    expect(cancelNotice({ result: 'canceled' })).toEqual({
      needsManualCancel: false,
      text: '訂單已取消，旅館系統的訂單也一起取消了',
    });
  });
});
