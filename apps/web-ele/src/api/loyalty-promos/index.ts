import { requestClient } from '#/api/request';

/** 新客領點活動（例如 Dcard 新客 100 元 Yumie 金）設定，來自 yumie-backend `loyalty-promos`。 */
export interface LoyaltyPromo {
  active: boolean;
  endAt: null | string;
  hotelIds: string[];
  label: string;
  points: number;
  promoId: string;
  startAt: null | string;
  validityDays: number;
}

/** 活動成效。點數用量查不到會員系統的人另計在 pointsUnknown。 */
export interface LoyaltyPromoReport {
  arrivedClaimants: number;
  arrivedOrders: number;
  arrivedRevenue: number;
  bookedClaimants: number;
  /** 依廣告組（utm_content）分；舊後端沒有這欄。 */
  byAdContent?: Record<
    string,
    {
      arrivedOrders: number;
      arrivedRevenue: number;
      claimed: number;
      usedClaimants: number;
    }
  >;
  byHotel: Record<
    string,
    { arrivedOrders: number; arrivedRevenue: number; claimed: number }
  >;
  claimed: number;
  label: string;
  orders: number;
  pointsExpired: number;
  pointsGranted: number;
  pointsRemaining: number;
  pointsUnknown: number;
  pointsUsed: number;
  promoId: string;
  /** 最近的領取（新到舊，最多 50 筆），不含客人資料。 */
  recentClaims?: Array<{
    adContent: string;
    grantedAt: null | string;
    hotelId: string;
  }>;
  redeemAmount: number;
  repeatClaimants: number;
  usedClaimants: number;
}

export const loyaltyPromosApi = {
  /** GET /v2/loyalty-promos — superAdmin only */
  list() {
    return requestClient.get<LoyaltyPromo[]>('/loyalty-promos');
  },
  /** GET /v2/loyalty-promos/:promoId/report — superAdmin only */
  report(promoId: string) {
    return requestClient.get<LoyaltyPromoReport>(
      `/loyalty-promos/${encodeURIComponent(promoId)}/report`,
    );
  },
};
