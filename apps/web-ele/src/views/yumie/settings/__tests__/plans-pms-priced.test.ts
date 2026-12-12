import type { App } from 'vue';

import { createApp, nextTick } from 'vue';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import PlansPage from '../plans.vue';

// 休息價格由浮逸後台的休息價格表提供的旅館（flyKioskApi.pmsRestPrices = true）：
// 專案的周間／周末售價與休息時間只能看，存檔不送這四個欄位；其他旅館照舊。

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  hotel: {
    currentHotelId: 'h1',
    currentHotelMeta: {
      flyKioskApi: { enabled: true },
      hotelName: '測試館',
    } as Record<string, unknown>,
  },
}));
vi.mock('#/api/plans', () => ({
  plansApi: {
    archive: vi.fn(),
    create: vi.fn(),
    delete: vi.fn(),
    list: async () => [
      {
        archived: false,
        disable: false,
        disabledWeekdays: [],
        flyKioskPlanId: '12',
        id: 'p1',
        planName: '休息 3 小時',
        pmsStopped: false,
        roomTypeId: 'rt1',
        sequence: '1',
        weekendListPrice: 1500,
        weekendPrice: 990,
        weekendQkDuration: 180,
        weekListPrice: 1200,
        weekPrice: 790,
        weekQkDuration: 0,
      },
    ],
    update: mocks.update,
  },
  QK_DURATION_OPTIONS: [
    { label: '3 小時', value: 180 },
    { label: '4 小時', value: 240 },
  ],
  WEEKDAY_LABELS: [],
}));
vi.mock('#/api/room-types', () => ({
  roomTypesApi: {
    list: async () => [{ id: 'rt1', RoomTypeName: '標準' }],
  },
}));
vi.mock('#/components/ImageUpload.vue', () => ({
  default: { render: () => null },
}));
vi.mock('@vben/stores', () => ({
  useUserStore: () => ({ userInfo: { roles: ['admin'] } }),
}));
vi.mock('#/store/hotel', async () => {
  const { reactive } = await import('vue');
  mocks.hotel = reactive(mocks.hotel);
  return { useHotelStore: () => mocks.hotel };
});

let app: App | undefined;
async function settle() {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();
  }
}
async function mountPage() {
  const container = document.createElement('div');
  document.body.append(container);
  app = createApp(PlansPage);
  app.directive('loading', {});
  app.mount(container);
  await settle();
}
function clickButton(text: string) {
  const button = [...document.querySelectorAll('button')].find(
    (b) => (b.textContent ?? '').trim() === text,
  );
  if (!button) throw new Error(`no button ${text}`);
  button.click();
}
function priceInputs(): HTMLInputElement[] {
  return [
    ...document.querySelectorAll<HTMLInputElement>('.el-input-number input'),
  ];
}

beforeEach(() => {
  mocks.update.mockReset();
  mocks.update.mockResolvedValue({});
});
afterEach(() => {
  app?.unmount();
  app = undefined;
  document.body.innerHTML = '';
});

describe('專案設定：PMS 提供價格的旅館售價只能看', () => {
  it('一般旅館照舊可以改售價', async () => {
    mocks.hotel.currentHotelMeta = {
      ...mocks.hotel.currentHotelMeta,
      flyKioskApi: { enabled: true, pmsInventory: true },
    };
    await mountPage();
    expect(document.body.textContent).not.toContain(
      '價格由浮逸後台的休息價格表提供',
    );
    clickButton('編輯');
    await settle();
    const inputs = priceInputs();
    expect(inputs.length).toBe(4);
    expect(inputs.every((i) => !i.disabled)).toBe(true);
  });

  it('pMS 價格旅館：有提示、售價鎖住（定價可改）、存檔不送售價與時數', async () => {
    mocks.hotel.currentHotelMeta = {
      ...mocks.hotel.currentHotelMeta,
      flyKioskApi: { enabled: true, pmsInventory: true, pmsRestPrices: true },
    };
    await mountPage();
    expect(document.body.textContent).toContain(
      '價格由浮逸後台的休息價格表提供',
    );
    clickButton('編輯');
    await settle();
    // 順序：周間售價、周間定價、周末售價、周末定價
    expect(priceInputs().map((i) => i.disabled)).toEqual([
      true,
      false,
      true,
      false,
    ]);
    clickButton('儲存');
    await settle();
    expect(mocks.update).toHaveBeenCalledTimes(1);
    const [, payload] = mocks.update.mock.calls[0] ?? [];
    expect(payload).toMatchObject({
      planName: '休息 3 小時',
      weekListPrice: 1200,
    });
    for (const field of [
      'weekPrice',
      'weekendPrice',
      'weekQkDuration',
      'weekendQkDuration',
    ]) {
      expect(payload).not.toHaveProperty(field);
    }
  });
});
