import type { App } from 'vue';

import { createApp, nextTick } from 'vue';

import { afterEach, describe, expect, it, vi } from 'vitest';

import AvailabilityPage from '../availability.vue';

// 可入住時段由浮逸 PMS 管的專案（plans.{id}.pmsSlotsManaged = true）：
// 時段只能看，有提示、沒有儲存按鈕、格子鎖住，同步調整也不列；其他專案照舊。

const mocks = vi.hoisted(() => ({
  updateAvailability: vi.fn(),
  hotel: {
    currentHotelId: 'h1',
    currentHotelMeta: {
      bookingInterval: 60,
      hotelName: '測試館',
      plans: {},
    } as Record<string, unknown>,
  },
}));
vi.mock('#/api/plans', async () => {
  const { PMS_SLOTS_MANAGED_HINT } = await import('#/api/plans/types');
  return {
    PMS_SLOTS_MANAGED_HINT,
    generateSlotKeys: (interval: number) =>
      Array.from({ length: (24 * 60) / interval }, (_, i) => {
        const m = i * interval;
        return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      }),
    plansApi: { updateAvailability: mocks.updateAvailability },
  };
});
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
async function mountPage(plans: Record<string, unknown>) {
  mocks.hotel.currentHotelMeta = { ...mocks.hotel.currentHotelMeta, plans };
  const container = document.createElement('div');
  document.body.append(container);
  app = createApp(AvailabilityPage);
  app.mount(container);
  await settle();
}
function buttonTexts(): string[] {
  return [...document.querySelectorAll('button')].map((b) =>
    (b.textContent ?? '').trim(),
  );
}
const slotInputs = () =>
  document.querySelectorAll<HTMLInputElement>('.slot-cell input');

afterEach(() => {
  app?.unmount();
  app = undefined;
  document.body.innerHTML = '';
});

describe('時段管理：PMS 管可入住時段的專案只能看', () => {
  it('一般專案照舊可以改', async () => {
    await mountPage({
      p1: { availability: { '10:00': true }, planName: '休息 3 小時' },
    });
    expect(document.body.textContent).not.toContain('由 PMS 管理');
    expect(buttonTexts()).toContain('儲存');
    expect(slotInputs().length).toBeGreaterThan(0);
    expect([...slotInputs()].every((i) => !i.disabled)).toBe(true);
  });

  it('開放時段由 PMS 管的專案：有提示、沒有儲存按鈕、格子鎖住', async () => {
    await mountPage({
      p1: {
        availability: { '10:00': true },
        planName: '休息 3 小時',
        pmsSlotsManaged: true,
      },
    });
    expect(document.body.textContent).toContain(
      '這個專案的可入住時段由 PMS 管理',
    );
    expect(document.body.textContent).toContain('方案開放時段');
    expect(buttonTexts()).not.toContain('儲存');
    expect(buttonTexts()).not.toContain('全部開啟');
    expect(slotInputs().length).toBeGreaterThan(0);
    expect([...slotInputs()].every((i) => i.disabled)).toBe(true);
    // 只有 PMS 管的專案時，同步調整按不下去
    const batch = [...document.querySelectorAll('button')].find(
      (b) => (b.textContent ?? '').trim() === '同步調整',
    );
    expect(batch?.disabled).toBe(true);
  });
});
