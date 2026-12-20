/**
 * vben 預設 RouteMeta 沒有 `requiresLoyalty`。此處擴充給 Loyalty
 * menu filter 與 route guard 用（見 router/access.ts、layouts/basic.vue）。
 */
import 'vue-router';

declare module 'vue-router' {
  interface RouteMeta {
    requiresLoyalty?: boolean;
    /** 搭配 requiresLoyalty：連 superAdmin 也要旅館開會員才能進 */
    requiresLoyaltyStrict?: boolean;
  }
}
