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

const AD_NAMES: Record<string, string> = {
  '(未標示)': '連結沒標廣告組（Dcard 台中學校版）',
  '(沒有紀錄)': '沒有紀錄（12/25 前領的）',
  love_board: 'Dcard 感情版',
  retarget: 'Dcard 再行銷',
  taichung_board: 'Dcard 台中版',
};

/** 廣告組名稱：認得的換成中文，其他顯示原本的 utm_content。 */
export function adName(adContent: string): string {
  return AD_NAMES[adContent] ?? adContent;
}

export interface PromoAdRow {
  adContent: string;
  adName: string;
  arrivedOrders: number;
  arrivedRevenue: number;
  claimed: number;
  usedClaimants: number;
}

/** 各廣告組列：領取多的排前面，再依營收。 */
export function buildAdRows(report: LoyaltyPromoReport): PromoAdRow[] {
  return Object.entries(report.byAdContent ?? {})
    .map(([adContent, row]) => ({
      ...row,
      adContent,
      adName: adName(adContent),
    }))
    .toSorted(
      (a, b) => b.claimed - a.claimed || b.arrivedRevenue - a.arrivedRevenue,
    );
}

/** 領取時間（台灣時間，到分鐘）。 */
export function claimTime(iso: null | string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('zh-TW', {
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
    minute: '2-digit',
    month: '2-digit',
    timeZone: 'Asia/Taipei',
  });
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
