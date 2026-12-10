import type { App } from 'vue';

import { createApp, nextTick } from 'vue';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import InventoryPage from '../inventory.vue';

// 房量由浮逸 PMS 推送的旅館（flyKioskApi.pmsInventory = true）：
// 每日房量只能看，不顯示儲存／同步調整，格子不能改；其他旅館照舊。

const mocks = vi.hoisted(() => ({
  listAll: vi.fn(),
  hotel: {
    currentHotelId: 'h1',
    currentHotelMeta: {
      bookingInterval: 60,
      flyKioskApi: { enabled: true, pmsInventory: false },
      hotelName: '測試館',
    } as Record<string, unknown>,
  },
}));
vi.mock('#/api/inventory', () => ({
  formatHHmm: (key: string) => `${key.slice(0, 2)}:${key.slice(2, 4)}`,
  generateTimeFragments: (interval: number) =>
    Array.from({ length: (24 * 60) / interval }, (_, i) => {
      const m = i * interval;
      const hh = String(Math.floor(m / 60)).padStart(2, '0');
      return `${hh}${String(m % 60).padStart(2, '0')}`;
    }),
  inventoryApi: {
    batch: vi.fn(),
    listAll: mocks.listAll,
    syncToHotelDoc: vi.fn(),
    update: vi.fn(),
  },
}));
vi.mock('#/api/room-types', () => ({
  roomTypesApi: {
    list: async () => [
      { associatePlansId: ['p1'], id: 'rt1', RoomTypeName: '休息房' },
    ],
  },
}));
vi.mock('#/store/hotel', async () => {
  const { reactive } = await import('vue');
  mocks.hotel = reactive(mocks.hotel);
  return { useHotelStore: () => mocks.hotel };
});

let app: App | undefined;
async function settle() {
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();
  }
}
async function mountPage() {
  const container = document.createElement('div');
  document.body.append(container);
  app = createApp(InventoryPage);
  app.directive('loading', {});
  app.mount(container);
  await settle();
}
function buttonTexts(): string[] {
  return [...document.querySelectorAll('button')].map((b) =>
    (b.textContent ?? '').trim(),
  );
}

beforeEach(() => {
  mocks.listAll.mockResolvedValue({ byRoomType: { rt1: {} } });
});
afterEach(() => {
  app?.unmount();
  app = undefined;
  document.body.innerHTML = '';
});

describe('每日房量：浮逸 PMS 推送的旅館只能看', () => {
  it('一般旅館照舊可以改', async () => {
    mocks.hotel.currentHotelMeta = {
      ...mocks.hotel.currentHotelMeta,
      flyKioskApi: { enabled: true, pmsInventory: false },
    };
    await mountPage();
    expect(document.body.textContent).not.toContain('只能看、不能改');
    expect(buttonTexts().some((t) => t.startsWith('儲存'))).toBe(true);
    expect(buttonTexts()).toContain('同步調整');
    const inputs = document.querySelectorAll<HTMLInputElement>(
      '.inv-cell input',
    );
    expect(inputs.length).toBeGreaterThan(0);
    expect([...inputs].every((i) => !i.disabled)).toBe(true);
  });

  it('PMS 推送的旅館：有提示、沒有儲存按鈕、格子鎖住', async () => {
    mocks.hotel.currentHotelMeta = {
      ...mocks.hotel.currentHotelMeta,
      flyKioskApi: { enabled: true, pmsInventory: true },
    };
    await mountPage();
    expect(document.body.textContent).toContain('只能看、不能改');
    expect(document.body.textContent).toContain('休息時段上限');
    expect(buttonTexts().some((t) => t.startsWith('儲存'))).toBe(false);
    expect(buttonTexts()).not.toContain('同步調整');
    expect(buttonTexts()).not.toContain('整列歸 0');
    const inputs = document.querySelectorAll<HTMLInputElement>(
      '.inv-cell input',
    );
    expect(inputs.length).toBeGreaterThan(0);
    expect([...inputs].every((i) => i.disabled)).toBe(true);
  });
});
