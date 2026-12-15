/**
 * Plans 即時訂閱（衍生自 hotel doc 的 `plans` keyed object）。
 *
 * 對應舊 qk-plans / qk-availability 頁面用的 onSnapshot 即時更新。
 * 真實 Firestore shape 詳見 plan §1.3。
 */
import { computed } from 'vue';

import { useHotelStore } from '#/store/hotel';

export interface YumiePlanRaw {
  [key: string]: unknown;
  availability?: Record<string, boolean>;
  disable?: boolean;
  disabledWeekdays?: number[];
  flyKioskPlanId?: string;
  flyKioskRoomTypeId?: string;
  imagePath?: string;
  inventory?: Record<string, number>;
  intervalQuantity?: Record<string, number>;
  planName?: string;
  /** true = 可入住時段由浮逸 PMS 管，這裡不能改 */
  pmsSlotsManaged?: boolean;
  roomTypeId?: string;
  sequence?: string;
  weekendListPrice?: string;
  weekendPrice?: string;
  weekendQkDuration?: string;
  weekListPrice?: string;
  weekPrice?: string;
  weekQkDuration?: string;
}

/** YumiePlanRaw plus the Firestore key promoted to a typed `id` field. */
export type YumiePlan = YumiePlanRaw & { id: string };

export function usePlansSnapshot() {
  const hotelStore = useHotelStore();
  const plansMap = computed<Record<string, YumiePlanRaw>>(() => {
    const raw = hotelStore.currentHotelMeta?.plans;
    return (raw as Record<string, YumiePlanRaw> | undefined) ?? {};
  });
  const plansList = computed<YumiePlan[]>(() =>
    Object.entries(plansMap.value)
      .map(([id, plan]) => ({ ...plan, id }))
      .toSorted((a, b) =>
        (a.sequence ?? '').localeCompare(b.sequence ?? '', undefined, {
          numeric: true,
        }),
      ),
  );
  return { plansList, plansMap };
}
