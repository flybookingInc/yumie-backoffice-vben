import type { LoyaltyPromoReport } from '#/api/loyalty-promos';

const HOTEL_NAMES: Record<string, string> = {
  'fooyee-tcstation': '台中車站館',
  'fooyee-wenxinzq': '文心中清館',
  'fooyee-yizhong': '一中館',
  'fooyee-yonghe': '永和館',
};

export function hotelName(hotelId: string): string {
  return HOTEL_NAMES[hotelId] ?? hotelId;
}

/** 百分比文字；分母 0 顯示「—」。 */
export function percent(part: number, whole: number): string {
  if (!whole) return '—';
  return `${Math.round((part / whole) * 100)}%`;
}

export interface PromoHotelRow {
  arrivedOrders: number;
  arrivedRevenue: number;
  claimed: number;
  hotelId: string;
  hotelName: string;
}

/** 各館列：領取多的排前面，再依營收。 */
export function buildHotelRows(report: LoyaltyPromoReport): PromoHotelRow[] {
  return Object.entries(report.byHotel)
    .map(([hotelId, row]) => ({
      ...row,
      hotelId,
      hotelName: hotelName(hotelId),
    }))
    .toSorted(
      (a, b) => b.claimed - a.claimed || b.arrivedRevenue - a.arrivedRevenue,
    );
}

/** 活動期間文字。 */
export function promoPeriod(
  startAt: null | string,
  endAt: null | string,
): string {
  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString('zh-TW', { timeZone: 'Asia/Taipei' });
  if (!startAt && !endAt) return '不限期間';
  return `${startAt ? fmt(startAt) : '即日起'} ～ ${endAt ? fmt(endAt) : '不限'}`;
}
