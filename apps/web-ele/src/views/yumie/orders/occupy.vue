<script lang="ts" setup>
import type { ExtraBuyItem, Order } from '#/api/orders';

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';

import { useUserStore } from '@vben/stores';

import { useDebounceFn } from '@vueuse/core';
import {
  ElButton,
  ElCard,
  ElDatePicker,
  ElMessage,
  ElMessageBox,
  ElPopconfirm,
  ElSpace,
  ElTable,
  ElTableColumn,
  ElTag,
  ElTooltip,
} from 'element-plus';

import { ordersApi } from '#/api/orders';
import { useOrdersSnapshot } from '#/composables/useOrdersSnapshot';
import { useHotelStore } from '#/store/hotel';
import { taipeiTime } from '#/utils/datetime';

import { cancelNotice } from './cancel-notice';
import { canRefundCancel as isRefundCancelAvailable } from './refund-cancel';

defineOptions({ name: 'OrdersOccupyPage' });

interface TimeGroupRow {
  __type: 'time-group';
  count: number;
  id: string;
  time: string;
}

type TableRow = Order | TimeGroupRow;

interface OrderLoyaltyDisplayState {
  intent?: null | {
    redeemAmount?: null | number | string;
  };
}

const hotelStore = useHotelStore();
const userStore = useUserStore();

const rows = ref<Order[]>([]);
const loading = ref(false);
const refundCancelNow = ref(Date.now());
let refundCancelTimer: number | undefined;

function todayTaipei(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Taipei' });
}

const selectedDate = ref<string>(todayTaipei());

const currentHotelId = computed(() => hotelStore.currentHotelId);
const loyaltyEnabled = computed(
  () => hotelStore.currentHotelMeta?.loyalty?.enabled === true,
);
const isSuperAdmin = computed(
  () => userStore.userInfo?.roles?.includes('superAdmin') === true,
);
const showLoyaltyColumns = computed(
  () => loyaltyEnabled.value || isSuperAdmin.value,
);
const tableColumnCount = computed(() => (showLoyaltyColumns.value ? 11 : 8));

function canShowRefundCancel(row: Order): boolean {
  return isRefundCancelAvailable(row, refundCancelNow.value);
}

/**
 * 訂單統計：
 *  - total = 全部訂單筆數
 *  - actual = 實際訂單數 = total - 取消(客戶) - 取消(業者) - No Show
 *    （等同 status 仍是 'OK' 或 '抵達' 的訂單數）
 */
const orderStats = computed(() => {
  let canceled = 0;
  let canceledByAdmin = 0;
  let noShow = 0;
  for (const r of rows.value) {
    switch (r.status) {
      case 'Canceled': {
        canceled++;
        break;
      }
      case 'CanceledByAdmin': {
        canceledByAdmin++;
        break;
      }
      case 'NoShow': {
        noShow++;
        break;
      }
    }
  }
  const total = rows.value.length;
  return {
    actual: total - canceled - canceledByAdmin - noShow,
    canceled,
    canceledByAdmin,
    noShow,
    total,
  };
});

const groupedRows = computed<TableRow[]>(() => {
  const sortedRows = [...rows.value].toSorted((a, b) => {
    const timeCompare = orderTime(a).localeCompare(orderTime(b));
    if (timeCompare !== 0) return timeCompare;
    return (a.qkNumber ?? '').localeCompare(b.qkNumber ?? '');
  });
  const counts = new Map<string, number>();
  for (const row of sortedRows) {
    const time = orderTime(row);
    counts.set(time, (counts.get(time) ?? 0) + 1);
  }

  const result: TableRow[] = [];
  let previousTime = '';
  for (const row of sortedRows) {
    const time = orderTime(row);
    if (time !== previousTime) {
      result.push({
        __type: 'time-group',
        count: counts.get(time) ?? 0,
        id: `time-group-${time}`,
        time,
      });
      previousTime = time;
    }
    result.push(row);
  }
  return result;
});

/** 偵測重複的 qkNumber / phone — 對齊舊版警告 icon 邏輯 */
const duplicateQkNumbers = computed(() => {
  const seen = new Map<string, number>();
  for (const r of rows.value) {
    if (!r.qkNumber) continue;
    seen.set(r.qkNumber, (seen.get(r.qkNumber) ?? 0) + 1);
  }
  return new Set([...seen.entries()].filter(([, c]) => c > 1).map(([k]) => k));
});
/** 已按「顯示電話」的完整號碼（只存在這個頁面，換日期／重新整理就清掉） */
const revealedPhones = ref<Record<string, string>>({});
const revealingId = ref('');

async function revealPhone(row: Order): Promise<void> {
  revealingId.value = row.id;
  try {
    const result = await ordersApi.revealGuestPhone(row.id);
    revealedPhones.value = {
      ...revealedPhones.value,
      [row.id]: result.phone || '（無電話）',
    };
    if (typeof result.remaining === 'number' && result.remaining <= 5) {
      ElMessage.warning(`今天還可以查看 ${result.remaining} 次完整電話`);
    }
  } catch {
    // 錯誤訊息（例如「今日查看電話次數已達上限，請聯絡管理員」）由 request client 顯示
  } finally {
    revealingId.value = '';
  }
}

async function load(): Promise<void> {
  const hotelId = currentHotelId.value;
  rows.value = [];
  revealedPhones.value = {};
  if (!hotelId) return;
  loading.value = true;
  try {
    const result = await ordersApi.list({
      date: selectedDate.value,
      hotelId,
    });
    if (currentHotelId.value !== hotelId) return;
    rows.value = result;
  } finally {
    loading.value = false;
  }
}

async function loadSilently(): Promise<void> {
  const hotelId = currentHotelId.value;
  if (!hotelId) return;
  try {
    const result = await ordersApi.list({
      date: selectedDate.value,
      hotelId,
    });
    if (currentHotelId.value !== hotelId) return;
    rows.value = result;
  } catch {
    // 靜默失敗，不清空現有資料
  }
}

async function markArrived(row: Order): Promise<void> {
  try {
    await ordersApi.updateStatus(row.id, '抵達');
    row.status = '抵達';
    ElMessage.success('已標記為抵達');
  } catch {
    // request interceptor toasted
  }
}

async function cancel(row: Order): Promise<void> {
  try {
    // 業者後台取消 → CanceledByAdmin（與客戶端取消 'Canceled' 區分，列表顯示「取消(業者)」）
    const { pmsCancel } = await ordersApi.updateStatus(
      row.id,
      'CanceledByAdmin',
    );
    row.status = 'CanceledByAdmin';
    const notice = cancelNotice(pmsCancel);
    if (notice.needsManualCancel) {
      // 要人工處理，不能只跳幾秒就消失
      void ElMessageBox.alert(notice.text, '旅館系統的訂單還沒取消', {
        confirmButtonText: '知道了',
        type: 'warning',
      }).catch(() => undefined);
    } else {
      ElMessage.success(notice.text);
    }
  } catch {
    // interceptor toasted
  }
}

/**
 * 客人 check-in 後對房間不滿意要求退費。與一般取消的差別只在時機——訂單已抵達，
 * 所以入口分開、文案講明是退款。後端收到 CanceledByAdmin 會釋放折抵的點數，
 * 並清掉尚未發出的發點排程。實際退款金流仍由櫃台在 PMS / 金流端處理。
 */
async function refundCancel(row: Order): Promise<void> {
  try {
    await ordersApi.updateStatus(row.id, 'CanceledByAdmin');
    row.status = 'CanceledByAdmin';
    ElMessage.success('已退款取消，點數不會發放');
  } catch {
    // interceptor toasted
  }
}

async function markNoShow(row: Order): Promise<void> {
  try {
    await ordersApi.updateStatus(row.id, 'NoShow');
    row.status = 'NoShow';
    ElMessage.success('已標記為 No Show');
  } catch {
    // interceptor toasted
  }
}

function hoursLabel(minutes: number): string {
  if (!minutes) return '-';
  if (minutes % 60 === 0) return `${minutes / 60} hr`;
  return `${(minutes / 60).toFixed(1)} hr`;
}

function formatPrice(n: number): string {
  return n > 0 ? `NT$ ${n.toLocaleString('zh-TW')}` : '-';
}

function formatDiscount(row: Order): string {
  const loyalty = row.loyalty as null | OrderLoyaltyDisplayState | undefined;
  const raw = loyalty?.intent?.redeemAmount;
  const amount =
    typeof raw === 'number' ? raw : (typeof raw === 'string' ? Number(raw) : 0);
  return Number.isFinite(amount) && amount > 0
    ? `NT$ ${amount.toLocaleString('zh-TW')}`
    : '-';
}

/** 加時來源：referral 勝出顯示「推薦碼」，否則顯示會員等級碼（含舊訂單 source fallback）。 */
function levelLabel(row: Order): string {
  const mb = row.membershipBenefit as
    | undefined
    | { levelCode?: null | string; source?: null | string };
  if (mb?.source === 'referral') return '推薦碼';
  return mb?.levelCode ?? '-';
}

function extraBuyDisplay(items: ExtraBuyItem[]): string {
  if (!items?.length) return '-';
  return items
    .map(
      (it) => `${it.itemName ?? ''} $${it.itemPrice ?? 0} × ${it.itemAmt ?? 0}`,
    )
    .join('\n');
}

function isTimeGroupRow(row: TableRow): row is TimeGroupRow {
  return (row as TimeGroupRow).__type === 'time-group';
}

function orderTime(row: Order): string {
  // checkInTime 已是台灣時間；fallback 的 checkinDatetime 是 UTC ISO，要換算
  return row.checkInTime || taipeiTime(row.checkinDatetime);
}

function rowKey(row: TableRow): string {
  return row.id;
}

function tableRowClassName({ row }: { row: TableRow }): string {
  return isTimeGroupRow(row) ? 'order-time-group-row' : '';
}

function spanMethod({
  columnIndex,
  row,
}: {
  columnIndex: number;
  row: TableRow;
}): [number, number] | undefined {
  if (!isTimeGroupRow(row)) return undefined;
  return columnIndex === 0 ? [1, tableColumnCount.value] : [0, 0];
}

// 只訂閱 selectedDate 當天的訂單，作為「當天訂單有異動」的即時訊號。
const { orders: _firestoreOrders } = useOrdersSnapshot(selectedDate);
const reloadSilentlyDebounced = useDebounceFn(() => void loadSilently(), 500);

// 單一抓取觸發點，避免初始雙抓：
// - context（hotelId / date）變動 → load()（顯示 spinner、清空舊資料）。
//   重新訂閱後 Firestore 必然回傳一次「首次 snapshot」，與 load() 重複，故抑制它。
// - 之後的即時異動 → debounce 後 loadSilently()（不清空、不閃爍）。
let suppressNextSnapshot = false;

watch(
  [currentHotelId, selectedDate],
  () => {
    suppressNextSnapshot = true;
    void load();
  },
  { immediate: true },
);

watch(_firestoreOrders, () => {
  if (suppressNextSnapshot) {
    suppressNextSnapshot = false;
    return;
  }
  void reloadSilentlyDebounced();
});

onMounted(() => {
  refundCancelTimer = window.setInterval(() => {
    refundCancelNow.value = Date.now();
  }, 30_000);
});

onBeforeUnmount(() => {
  if (refundCancelTimer !== undefined) window.clearInterval(refundCancelTimer);
});
</script>

<template>
  <div class="p-4">
    <ElCard>
      <template #header>
        <div class="flex items-center justify-between">
          <span>
            列表 —
            {{ hotelStore.currentHotelMeta?.hotelName ?? currentHotelId }}
            <ElTag size="small" type="info" style="margin-left: 8px">
              訂單 {{ orderStats.total }}
            </ElTag>
            <ElTag size="small" type="success" style="margin-left: 4px">
              實際 {{ orderStats.actual }}
            </ElTag>
            <ElTag
              v-if="orderStats.canceled > 0"
              size="small"
              type="info"
              style="margin-left: 4px"
            >
              取消 {{ orderStats.canceled }}
            </ElTag>
            <ElTag
              v-if="orderStats.canceledByAdmin > 0"
              size="small"
              type="danger"
              style="margin-left: 4px"
            >
              旅館取消 {{ orderStats.canceledByAdmin }}
            </ElTag>
            <ElTag
              v-if="orderStats.noShow > 0"
              size="small"
              type="warning"
              style="margin-left: 4px"
            >
              未到 {{ orderStats.noShow }}
            </ElTag>
          </span>
          <ElSpace>
            <ElDatePicker
              v-model="selectedDate"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="選擇日期"
              :clearable="false"
              style="width: 160px"
            />
            <ElButton type="primary" :loading="loading" @click="load">
              查詢
            </ElButton>
          </ElSpace>
        </div>
      </template>

      <div class="order-table-scroll">
        <ElTable
          v-loading="loading"
          class="order-table"
          :data="groupedRows"
          border
          :row-key="rowKey"
          :row-class-name="tableRowClassName"
          :span-method="spanMethod"
        >
          <ElTableColumn
            label="時段"
            prop="checkInTime"
            width="80"
            align="center"
          >
            <template #default="{ row }">
              <span v-if="isTimeGroupRow(row as TableRow)" class="time-group">
                {{ (row as TimeGroupRow).time }} ({{
                  (row as TimeGroupRow).count
                }})
              </span>
              <span v-else>{{ orderTime(row as Order) }}</span>
            </template>
          </ElTableColumn>
          <ElTableColumn label="預約號碼" width="120" align="center">
            <template #default="{ row }">
              <template v-if="!isTimeGroupRow(row as TableRow)">
                <span>{{ (row as Order).qkNumber ?? '-' }}</span>
              </template>
              <ElTag
                v-if="
                  !isTimeGroupRow(row as TableRow) &&
                  (row as Order).qkNumber &&
                  duplicateQkNumbers.has((row as Order).qkNumber!)
                "
                size="small"
                type="warning"
                style="margin-left: 4px"
                title="預約號碼重複"
              >
                重複
              </ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn label="方案" prop="planName" min-width="200">
            <template #default="{ row }">
              <span v-if="!isTimeGroupRow(row as TableRow)">
                {{ (row as Order).planName ?? '-' }}
              </span>
            </template>
          </ElTableColumn>
          <ElTableColumn label="時數" width="100" align="center">
            <template #default="{ row }">
              <span v-if="!isTimeGroupRow(row as TableRow)">
                {{ hoursLabel((row as Order).reservedMinutes) }}
              </span>
            </template>
          </ElTableColumn>
          <ElTableColumn label="現場要收" width="120" align="right">
            <template #default="{ row }">
              <span v-if="!isTimeGroupRow(row as TableRow)">
                {{ formatPrice((row as Order).priceRemaining) }}
              </span>
            </template>
          </ElTableColumn>

          <template v-if="showLoyaltyColumns">
            <ElTableColumn label="等級" width="80" align="center">
              <template #default="{ row }">
                <span v-if="!isTimeGroupRow(row as TableRow)">
                  {{ levelLabel(row as Order) }}
                </span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="會員加贈" width="90" align="center">
              <template #default="{ row }">
                <span v-if="!isTimeGroupRow(row as TableRow)">
                  {{
                    (
                      (row as Order).membershipBenefit as
                        | { freeRestMinutes?: number }
                        | undefined
                    )?.freeRestMinutes ?? 0
                  }}
                  分
                </span>
              </template>
            </ElTableColumn>
            <ElTableColumn label="折抵" width="55" align="center">
              <template #default="{ row }">
                <span v-if="!isTimeGroupRow(row as TableRow)">
                  {{ formatDiscount(row as Order) }}
                </span>
              </template>
            </ElTableColumn>
          </template>

          <ElTableColumn
            label="電話"
            prop="guestPhone"
            width="190"
            align="center"
          >
            <template #default="{ row }">
              <template v-if="!isTimeGroupRow(row as TableRow)">
                <span>{{
                  revealedPhones[(row as Order).id] ||
                  (row as Order).guestPhone ||
                  '-'
                }}</span>
                <ElButton
                  v-if="
                    (row as Order).guestPhone &&
                    !revealedPhones[(row as Order).id]
                  "
                  link
                  size="small"
                  type="primary"
                  style="margin-left: 4px"
                  :loading="revealingId === (row as Order).id"
                  @click="revealPhone(row as Order)"
                >
                  顯示
                </ElButton>
              </template>
              <ElTag
                v-if="
                  !isTimeGroupRow(row as TableRow) &&
                  (row as Order).guestPhoneDuplicate
                "
                size="small"
                type="warning"
                style="margin-left: 4px"
                title="重複電話"
              >
                重複
              </ElTag>
            </template>
          </ElTableColumn>
          <ElTableColumn label="加購" width="100" align="center">
            <template #default="{ row }">
              <ElTooltip
                v-if="
                  !isTimeGroupRow(row as TableRow) &&
                  (row as Order).extraBuy.items.length > 0
                "
                :content="extraBuyDisplay((row as Order).extraBuy.items)"
                placement="top"
              >
                <ElTag size="small" type="info">
                  {{ (row as Order).extraBuy.items.length }} 件
                </ElTag>
              </ElTooltip>
              <span
                v-else-if="!isTimeGroupRow(row as TableRow)"
                style="color: #888"
              >
                -
              </span>
            </template>
          </ElTableColumn>
          <ElTableColumn label="狀態" width="240" align="center">
            <template #default="{ row }">
              <template v-if="isTimeGroupRow(row as TableRow)"></template>
              <template v-else-if="(row as Order).status === 'Canceled'">
                <ElTag type="info" size="small">取消</ElTag>
              </template>
              <template v-else-if="(row as Order).status === 'CanceledByAdmin'">
                <ElTag type="danger" size="small">旅館取消</ElTag>
              </template>
              <template v-else-if="(row as Order).status === 'NoShow'">
                <ElTag type="warning" size="small">未到</ElTag>
              </template>
              <template v-else-if="(row as Order).status === '抵達'">
                <ElTag type="success" size="small">已到</ElTag>
                <ElPopconfirm
                  v-if="canShowRefundCancel(row as Order)"
                  title="確定退款取消？尚未發放的點數會一併取消。"
                  confirm-button-text="退款取消"
                  cancel-button-text="返回"
                  width="260"
                  @confirm="refundCancel(row as Order)"
                >
                  <template #reference>
                    <ElButton size="small" type="danger" link>
                      退款取消
                    </ElButton>
                  </template>
                </ElPopconfirm>
              </template>
              <template v-else>
                <ElPopconfirm
                  title="確定客人已到？"
                  confirm-button-text="標記"
                  cancel-button-text="返回"
                  @confirm="markArrived(row as Order)"
                >
                  <template #reference>
                    <ElButton size="small" type="primary" link>已到</ElButton>
                  </template>
                </ElPopconfirm>
                <ElPopconfirm
                  title="確定取消此訂單？"
                  confirm-button-text="取消訂單"
                  cancel-button-text="返回"
                  @confirm="cancel(row as Order)"
                >
                  <template #reference>
                    <ElButton size="small" type="danger" link>取消</ElButton>
                  </template>
                </ElPopconfirm>
                <ElPopconfirm
                  title="確定客人沒來？會標記為「未到」。"
                  confirm-button-text="標記"
                  cancel-button-text="返回"
                  @confirm="markNoShow(row as Order)"
                >
                  <template #reference>
                    <ElButton size="small" type="warning" link> 未到 </ElButton>
                  </template>
                </ElPopconfirm>
              </template>
            </template>
          </ElTableColumn>
        </ElTable>
      </div>
    </ElCard>
  </div>
</template>

<style scoped>
.order-table-scroll {
  overflow-x: auto;
}

.order-table {
  min-width: 1335px;
}

:deep(.order-time-group-row) {
  --el-table-tr-bg-color: #e7e7e7;

  font-weight: 700;
}

:deep(.order-time-group-row:hover > td.el-table__cell) {
  background-color: #cfcfcf !important;
}

:deep(.order-time-group-row .cell) {
  justify-content: flex-start;
  padding: 6px 16px;
  text-align: left;
}

.time-group {
  display: inline-flex;
  font-size: 14px;
  line-height: 24px;
  color: var(--el-text-color-primary);
}
</style>
