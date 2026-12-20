import type { RouteRecordRaw } from 'vue-router';

/**
 * Yumie Backoffice routes — 1:1 對齊舊版 navbar 樹（plan §5.1）。
 *
 * 結構：
 * ```
 * 訂單   /orders/{occupy, booking}
 * 房況   /rooms/{inventory, availability}
 * 加購   /extras
 * 數據   /reports/{sms, sms-billing, loyalty-promos}   [sms-billing → superAdmin；loyalty-promos → superAdmin＋旅館開會員]
 * 設定   /settings/{room-types, plans, hotel, membership-benefits, users, super-admin}
 *                                       [users, super-admin → superAdmin]
 *                                       [membership-benefits → requiresLoyalty]
 * ```
 *
 * Phase 6 已完成：每個 leaf 都指向真實 view，不再使用 placeholder。
 * 會員選單改由 yumie-backend `/v2/menu/all` 產生。
 */
const routes: RouteRecordRaw[] = [
  // 訂單
  {
    children: [
      {
        component: () => import('#/views/yumie/orders/occupy.vue'),
        meta: { icon: 'lucide:clipboard-list', title: '訂單列表' },
        name: 'OrdersOccupy',
        path: '/orders/occupy',
      },
      {
        component: () => import('#/views/yumie/orders/booking.vue'),
        meta: { icon: 'lucide:calendar-plus', title: '代客預約' },
        name: 'OrdersBooking',
        path: '/orders/booking',
      },
    ],
    meta: { icon: 'lucide:calendar-check', order: 1, title: '訂單' },
    name: 'Orders',
    path: '/orders',
  },

  // 房況
  {
    children: [
      {
        component: () => import('#/views/yumie/rooms/inventory.vue'),
        meta: { icon: 'lucide:warehouse', title: '每日房量' },
        name: 'RoomsInventory',
        path: '/rooms/inventory',
      },
      {
        component: () => import('#/views/yumie/rooms/availability.vue'),
        meta: { icon: 'lucide:clock', title: '可訂時段' },
        name: 'RoomsAvailability',
        path: '/rooms/availability',
      },
    ],
    meta: { icon: 'lucide:hotel', order: 2, title: '房況' },
    name: 'Rooms',
    path: '/rooms',
  },

  // 加購 — 舊版是 direct link，新版仍保留為單一子 route 以對齊 vben group structure
  {
    children: [
      {
        component: () => import('#/views/yumie/extras/index.vue'),
        meta: { icon: 'lucide:package-plus', title: '加購' },
        name: 'ExtrasIndex',
        path: '/extras',
      },
    ],
    meta: { icon: 'lucide:package-plus', order: 3, title: '加購' },
    name: 'Extras',
    path: '/extras-group',
  },

  // 數據
  {
    children: [
      {
        component: () => import('#/views/yumie/reports/yumie-credit.vue'),
        // 會員功能（Yumie 金扣抵）：沒開會員的旅館，非 superAdmin 由 guard 擋（與後端選單的 requiresLoyalty 一致）
        meta: {
          icon: 'lucide:coins',
          requiresLoyalty: true,
          title: 'Yumie 金扣抵報表',
        },
        name: 'ReportsYumieCredit',
        path: '/reports/yumie-credit',
      },
      {
        component: () => import('#/views/yumie/reports/customers.vue'),
        meta: {
          authority: ['superAdmin'],
          icon: 'lucide:users-round',
          title: '客戶',
        },
        name: 'ReportsCustomers',
        path: '/reports/customers',
      },
      {
        component: () => import('#/views/yumie/reports/sms.vue'),
        meta: { icon: 'lucide:message-square', title: '簡訊統計' },
        name: 'ReportsSms',
        path: '/reports/sms',
      },
      {
        component: () => import('#/views/yumie/reports/sms-code-lookup.vue'),
        meta: { icon: 'lucide:key-round', title: '驗證碼查詢' },
        name: 'ReportsSmsCodeLookup',
        path: '/reports/sms-code-lookup',
      },
      {
        component: () => import('#/views/yumie/reports/sms-lookup-audit.vue'),
        meta: {
          authority: ['superAdmin'],
          icon: 'lucide:scroll-text',
          title: '查詢稽核',
        },
        name: 'ReportsSmsLookupAudit',
        path: '/reports/sms-lookup-audit',
      },
      {
        component: () => import('#/views/yumie/reports/sms-billing.vue'),
        meta: {
          authority: ['superAdmin'],
          icon: 'lucide:wallet',
          title: '費用統計',
        },
        name: 'ReportsSmsBilling',
        path: '/reports/sms-billing',
      },
      {
        component: () => import('#/views/yumie/reports/loyalty-promos.vue'),
        meta: {
          authority: ['superAdmin'],
          icon: 'lucide:gift',
          // 只有開會員的旅館才顯示（連 superAdmin 也一樣，與後端選單一致）
          requiresLoyalty: true,
          requiresLoyaltyStrict: true,
          title: '新客活動成效',
        },
        name: 'ReportsLoyaltyPromos',
        path: '/reports/loyalty-promos',
      },
      {
        component: () =>
          import('#/views/yumie/reports/partner-performance.vue'),
        meta: { icon: 'lucide:handshake', title: '合作成效' },
        name: 'ReportsPartnerPerformance',
        path: '/reports/partner-performance',
      },
      {
        component: () => import('#/views/yumie/reports/partner-settlement.vue'),
        meta: { icon: 'lucide:receipt', title: '合作結算' },
        name: 'ReportsPartnerSettlement',
        path: '/reports/partner-settlement',
      },
    ],
    meta: { icon: 'lucide:bar-chart-3', order: 4, title: '報表' },
    name: 'Reports',
    path: '/reports',
  },

  // 設定
  {
    children: [
      {
        component: () => import('#/views/yumie/settings/room-types.vue'),
        meta: { icon: 'lucide:bed-double', title: '房型' },
        name: 'SettingsRoomTypes',
        path: '/settings/room-types',
      },
      {
        component: () => import('#/views/yumie/settings/plans.vue'),
        meta: { icon: 'lucide:tag', title: '專案' },
        name: 'SettingsPlans',
        path: '/settings/plans',
      },
      {
        component: () => import('#/views/yumie/settings/partners.vue'),
        meta: { icon: 'lucide:handshake', title: '合作夥伴' },
        name: 'SettingsPartners',
        path: '/settings/partners',
      },
      {
        component: () => import('#/views/yumie/settings/hotel.vue'),
        meta: { icon: 'lucide:building', title: '旅館設定' },
        name: 'SettingsHotel',
        path: '/settings/hotel',
      },
      {
        component: () =>
          import('#/views/yumie/settings/membership-benefits.vue'),
        meta: {
          icon: 'lucide:gift',
          requiresLoyalty: true,
          title: '會員等級福利',
        },
        name: 'SettingsMembershipBenefits',
        path: '/settings/membership-benefits',
      },
      {
        component: () => import('#/views/yumie/settings/users.vue'),
        meta: {
          authority: ['superAdmin'],
          icon: 'lucide:users',
          title: '後台帳號',
        },
        name: 'SettingsUsers',
        path: '/settings/users',
      },
      {
        component: () => import('#/views/yumie/settings/super-admin.vue'),
        meta: {
          authority: ['superAdmin'],
          icon: 'lucide:shield',
          title: '新增旅館（管理員）',
        },
        name: 'SettingsSuperAdmin',
        path: '/settings/super-admin',
      },
    ],
    meta: { icon: 'lucide:cog', order: 6, title: '設定' },
    name: 'Settings',
    path: '/settings',
  },
];

export default routes;
