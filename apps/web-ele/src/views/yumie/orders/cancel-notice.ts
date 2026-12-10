import type { PmsCancelOutcome } from '#/api/orders';

export interface CancelNotice {
  /** 旅館系統的訂單沒取消成功，要櫃台人工取消 */
  needsManualCancel: boolean;
  text: string;
}

/** 按「取消」之後要跟櫃台說什麼（pmsCancel 是後端回報的旅館系統取消結果） */
export function cancelNotice(pmsCancel?: PmsCancelOutcome): CancelNotice {
  if (pmsCancel?.result === 'failed') {
    return {
      needsManualCancel: true,
      text: `Yumie 的訂單已取消，但${pmsCancel.message ?? '旅館系統的訂單沒有取消成功，請人工取消'}。`,
    };
  }
  return {
    needsManualCancel: false,
    text:
      pmsCancel?.result === 'canceled'
        ? '訂單已取消，旅館系統的訂單也一起取消了'
        : '訂單已取消',
  };
}
