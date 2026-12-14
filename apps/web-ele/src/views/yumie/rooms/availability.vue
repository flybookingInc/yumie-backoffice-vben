<script lang="ts" setup>
import type { YumiePlan } from '#/composables/usePlansSnapshot';

import { computed, onMounted, onUnmounted, ref, watch } from 'vue';

import {
  ElAlert,
  ElButton,
  ElCard,
  ElCheckbox,
  ElCheckboxGroup,
  ElDialog,
  ElEmpty,
  ElMessage,
  ElRadio,
  ElRadioGroup,
  ElSpace,
  ElTabPane,
  ElTabs,
  ElTag,
} from 'element-plus';

import {
  generateSlotKeys,
  plansApi,
  PMS_SLOTS_MANAGED_HINT,
} from '#/api/plans';
import { usePlansSnapshot } from '#/composables/usePlansSnapshot';
import { useHotelStore } from '#/store/hotel';

defineOptions({ name: 'RoomsAvailabilityPage' });

const hotelStore = useHotelStore();
const { plansList: allPlans } = usePlansSnapshot();
/** 只列販售中的方案：停售或封存的方案不顯示，避免櫃台誤改 */
const plansList = computed(() =>
  allPlans.value.filter((p) => !p.disable && !p.archived),
);

const activePlanId = ref('');
const saving = ref(false);

/** Per-plan local draft 的 availability，從 hotel doc snapshot 同步進來，但允許未存檔的編輯 */
const drafts = ref<Record<string, Record<string, boolean>>>({});

const bookingInterval = computed(
  () => (hotelStore.currentHotelMeta?.bookingInterval as number) || 30,
);
const slotKeys = computed(() => generateSlotKeys(bookingInterval.value));

/** 將 snapshot 的 availability 同步進 draft（**不**覆蓋使用者正在編輯的 plan） */
function syncDraftsFromSnapshot(): void {
  const next: Record<string, Record<string, boolean>> = {};
  for (const plan of plansList.value) {
    const fromSnapshot = plan.availability ?? {};
    const existingDraft = drafts.value[plan.id];
    if (activePlanId.value === plan.id && existingDraft && isDirty(plan)) {
      // 使用者正在編輯這個 plan，保留 draft 不覆蓋
      next[plan.id] = existingDraft;
    } else {
      // 補齊缺漏的 slot keys（snapshot 可能不含某些 slot）
      const filled: Record<string, boolean> = {};
      for (const k of slotKeys.value) {
        filled[k] = fromSnapshot[k] === true;
      }
      next[plan.id] = filled;
    }
  }
  drafts.value = next;
}

watch(
  [() => plansList.value.map((p) => p.id).join(','), slotKeys],
  () => {
    syncDraftsFromSnapshot();
    const stillListed = plansList.value.some(
      (p) => p.id === activePlanId.value,
    );
    if (!stillListed) {
      activePlanId.value = plansList.value[0]?.id ?? '';
    }
  },
  { immediate: true },
);

function isDirty(plan: YumiePlan): boolean {
  const draft = drafts.value[plan.id];
  if (!draft) return false;
  const original = plan.availability ?? {};
  for (const k of slotKeys.value) {
    const fromOriginal = original[k] === true;
    const fromDraft = draft[k] === true;
    if (fromOriginal !== fromDraft) return true;
  }
  return false;
}

const activePlan = computed<null | YumiePlan>(() => {
  if (!activePlanId.value) return null;
  return plansList.value.find((p) => p.id === activePlanId.value) ?? null;
});
const activeDraft = computed<Record<string, boolean>>(() => {
  return drafts.value[activePlanId.value] ?? {};
});
/** 可入住時段由浮逸 PMS 管的專案：只能看，不能改（後端也不會存） */
function isPmsSlotsManaged(plan: null | undefined | YumiePlan): boolean {
  return plan?.pmsSlotsManaged === true;
}
const activeManaged = computed(() => isPmsSlotsManaged(activePlan.value));
/** 同步調整只列不是 PMS 管的專案 */
const editablePlans = computed(() =>
  plansList.value.filter((p) => !isPmsSlotsManaged(p)),
);
const activeDirty = computed(() =>
  activePlan.value ? isDirty(activePlan.value) : false,
);
const activeEnabledCount = computed(
  () => Object.values(activeDraft.value).filter((v) => v === true).length,
);

/* ============================ Shift-Click 範圍選取 + 批次勾選 ============================ */
const slotGridColumns = 8;
const rangeAnchor = ref<null | { index: number }>(null);
const selectedSlots = ref<Set<string>>(new Set());
const rangeFillValue = ref<boolean>(true);

function isSlotSelected(slot: string): boolean {
  return selectedSlots.value.has(slot);
}

function selectSlotRange(fromIndex: number, toIndex: number): void {
  const fromRow = Math.floor(fromIndex / slotGridColumns);
  const fromCol = fromIndex % slotGridColumns;
  const toRow = Math.floor(toIndex / slotGridColumns);
  const toCol = toIndex % slotGridColumns;
  const minRow = Math.min(fromRow, toRow);
  const maxRow = Math.max(fromRow, toRow);
  const minCol = Math.min(fromCol, toCol);
  const maxCol = Math.max(fromCol, toCol);
  const next = new Set<string>();

  for (let row = minRow; row <= maxRow; row++) {
    for (let col = minCol; col <= maxCol; col++) {
      const slot = slotKeys.value[row * slotGridColumns + col];
      if (slot) next.add(slot);
    }
  }
  selectedSlots.value = next;
}

function onSlotMouseDown(slot: string, e: MouseEvent): void {
  if (activeManaged.value) return;
  const index = slotKeys.value.indexOf(slot);
  if (index === -1) return;

  if (e.shiftKey && rangeAnchor.value) {
    e.preventDefault();
    selectSlotRange(rangeAnchor.value.index, index);
    return;
  }

  rangeAnchor.value = { index };
  selectedSlots.value = new Set([slot]);
}

function clearRangeSelection(): void {
  rangeAnchor.value = null;
  selectedSlots.value = new Set();
}

function applyRangeFill(): void {
  if (!activePlanId.value || selectedSlots.value.size < 2) return;
  const draft = drafts.value[activePlanId.value];
  if (!draft) return;
  for (const slot of selectedSlots.value) {
    draft[slot] = rangeFillValue.value;
  }
  ElMessage.success(
    `已${rangeFillValue.value ? '勾選' : '取消勾選'} ${selectedSlots.value.size} 格`,
  );
  clearRangeSelection();
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Escape' && selectedSlots.value.size > 0) {
    clearRangeSelection();
  }
}

watch(activePlanId, () => {
  clearRangeSelection();
});

onMounted(() => {
  document.addEventListener('keydown', onKeyDown);
});
onUnmounted(() => {
  document.removeEventListener('keydown', onKeyDown);
});

function toggleSlot(planId: string, slot: string): void {
  const draft = drafts.value[planId];
  if (!draft) return;
  draft[slot] = !draft[slot];
}

function setAll(planId: string, value: boolean): void {
  const draft = drafts.value[planId];
  if (!draft) return;
  for (const k of slotKeys.value) draft[k] = value;
}

function resetToSnapshot(planId: string): void {
  const plan = plansList.value.find((p) => p.id === planId);
  if (!plan) return;
  const filled: Record<string, boolean> = {};
  for (const k of slotKeys.value) {
    filled[k] = plan.availability?.[k] === true;
  }
  drafts.value[planId] = filled;
}

async function save(planId: string): Promise<void> {
  const draft = drafts.value[planId];
  if (!draft) return;
  saving.value = true;
  try {
    await plansApi.updateAvailability(planId, { ...draft });
    ElMessage.success('時段已儲存');
    // hotel doc onSnapshot 會自動把更新推回 currentHotelMeta；無需手動 reload
  } finally {
    saving.value = false;
  }
}

/* ============================ 同步調整批次 modal ============================ */
type SlotState = 'keep' | 'off' | 'on';

const batchOpen = ref(false);
const batchTargetPlanIds = ref<string[]>([]);
const batchSlotStates = ref<Record<string, SlotState>>({});
const batchSaving = ref(false);

function openBatch(presetPlanId?: string): void {
  batchTargetPlanIds.value =
    presetPlanId && editablePlans.value.some((p) => p.id === presetPlanId)
      ? [presetPlanId]
      : [];
  const init: Record<string, SlotState> = {};
  for (const k of slotKeys.value) init[k] = 'keep';
  batchSlotStates.value = init;
  batchOpen.value = true;
}

function setAllBatchSlots(state: SlotState): void {
  const next: Record<string, SlotState> = {};
  for (const k of slotKeys.value) next[k] = state;
  batchSlotStates.value = next;
}

const batchChangeCount = computed(
  () => Object.values(batchSlotStates.value).filter((s) => s !== 'keep').length,
);

async function applyBatch(): Promise<void> {
  if (batchTargetPlanIds.value.length === 0) {
    ElMessage.warning('請至少選擇一個專案');
    return;
  }
  if (batchChangeCount.value === 0) {
    ElMessage.warning('請至少調整一個時段（將「不變更」改為開啟或關閉）');
    return;
  }
  batchSaving.value = true;
  try {
    const tasks = batchTargetPlanIds.value.map(async (planId) => {
      const plan = plansList.value.find((p) => p.id === planId);
      if (!plan) return;
      const base: Record<string, boolean> = {};
      const original = plan.availability ?? {};
      for (const k of slotKeys.value) base[k] = original[k] === true;
      for (const k of slotKeys.value) {
        const state = batchSlotStates.value[k];
        if (state === 'on') base[k] = true;
        else if (state === 'off') base[k] = false;
      }
      await plansApi.updateAvailability(planId, base);
    });
    await Promise.all(tasks);
    ElMessage.success(`已同步調整 ${batchTargetPlanIds.value.length} 個專案`);
    batchOpen.value = false;
    // hotel doc onSnapshot 會把更新推回 currentHotelMeta，drafts 由 watch 自動同步
  } finally {
    batchSaving.value = false;
  }
}
</script>

<template>
  <div class="p-4">
    <ElCard>
      <template #header>
        <div class="flex items-center justify-between">
          <span>
            時段管理 —
            {{
              hotelStore.currentHotelMeta?.hotelName ??
              hotelStore.currentHotelId
            }}
            <ElTag size="small" type="info" style="margin-left: 8px">
              {{ bookingInterval }} 分鐘間隔 / {{ slotKeys.length }} 時段
            </ElTag>
          </span>
          <ElButton
            :disabled="editablePlans.length === 0"
            @click="openBatch(activePlanId)"
          >
            同步調整
          </ElButton>
        </div>
      </template>

      <ElEmpty v-if="plansList.length === 0" description="目前沒有販售中的方案" />

      <ElTabs v-else v-model="activePlanId" tab-position="left">
        <ElTabPane v-for="plan in plansList" :key="plan.id" :name="plan.id">
          <template #label>
            <span :style="{ color: plan.disable ? '#999' : undefined }">
              {{ plan.planName ?? plan.id }}
              <ElTag
                v-if="isPmsSlotsManaged(plan)"
                type="info"
                size="small"
                style="margin-left: 4px"
              >
                PMS 管理
              </ElTag>
              <ElTag
                v-if="drafts[plan.id] && plan === activePlan && activeDirty"
                type="warning"
                size="small"
                style="margin-left: 4px"
              >
                未存
              </ElTag>
            </span>
          </template>

          <div v-if="plan === activePlan" class="grid gap-3">
            <ElAlert
              v-if="activeManaged"
              type="info"
              :closable="false"
              show-icon
              :title="PMS_SLOTS_MANAGED_HINT"
            />
            <ElSpace wrap>
              <ElTag :type="plan.disable ? 'info' : 'success'" size="large">
                {{ plan.disable ? '方案停售中' : '方案販售中' }}
              </ElTag>
              <ElTag size="large">
                開放時段：{{ activeEnabledCount }} / {{ slotKeys.length }}
              </ElTag>
              <template v-if="!activeManaged">
                <ElButton size="small" @click="setAll(plan.id, true)">
                  全部開啟
                </ElButton>
                <ElButton size="small" @click="setAll(plan.id, false)">
                  全部關閉
                </ElButton>
                <ElButton
                  size="small"
                  :disabled="!activeDirty"
                  @click="resetToSnapshot(plan.id)"
                >
                  還原
                </ElButton>
                <ElButton
                  type="primary"
                  size="small"
                  :loading="saving"
                  :disabled="!activeDirty"
                  @click="save(plan.id)"
                >
                  儲存
                </ElButton>
              </template>
            </ElSpace>

            <div class="slot-grid">
              <div
                v-for="slot in slotKeys"
                :key="slot"
                class="slot-cell"
                :class="{ 'slot-cell--selected': isSlotSelected(slot) }"
                @mousedown.capture="onSlotMouseDown(slot, $event)"
              >
                <ElCheckbox
                  :model-value="activeDraft[slot] === true"
                  :label="slot"
                  :disabled="activeManaged"
                  border
                  size="small"
                  class="slot-checkbox"
                  @change="toggleSlot(plan.id, slot)"
                />
              </div>
            </div>

            <div v-if="!activeManaged" class="slot-tip">
              批次勾選：點一格設為起點 →
              <kbd>Shift</kbd> + 點另一格選取矩形範圍 →
              底部工具列選擇勾選/不勾選後套用。 <kbd>Esc</kbd> 取消選取。
            </div>
          </div>
        </ElTabPane>
      </ElTabs>
    </ElCard>

    <Teleport to="body">
      <div v-if="selectedSlots.size > 1" class="slot-range-bar">
        <span class="slot-range-bar__count">
          已選 <strong>{{ selectedSlots.size }}</strong> 格
        </span>
        <ElRadioGroup v-model="rangeFillValue" size="small">
          <ElRadio :value="true">勾選</ElRadio>
          <ElRadio :value="false">不勾選</ElRadio>
        </ElRadioGroup>
        <ElButton type="primary" size="small" @click="applyRangeFill">
          套用
        </ElButton>
        <ElButton size="small" @click="clearRangeSelection">清除</ElButton>
        <span class="slot-range-bar__hint">Esc 取消</span>
      </div>
    </Teleport>

    <ElDialog
      v-model="batchOpen"
      title="同步調整時段"
      width="720"
      :close-on-click-modal="false"
    >
      <div class="grid gap-4">
        <div>
          <div class="batch-section-title">
            套用至專案
            <span class="batch-hint">※ 僅會更新有勾選的專案</span>
          </div>
          <ElCheckboxGroup v-model="batchTargetPlanIds">
            <ElCheckbox
              v-for="plan in editablePlans"
              :key="plan.id"
              :value="plan.id"
              :label="plan.planName ?? plan.id"
              border
              size="small"
              style="margin: 4px 6px 4px 0"
            />
          </ElCheckboxGroup>
        </div>

        <div>
          <div class="batch-section-title">
            時段調整
            <span class="batch-hint">
              ※ 維持「不變更」的時段不會被覆蓋；已選 {{ batchChangeCount }} /
              {{ slotKeys.length }} 時段
            </span>
          </div>
          <ElSpace wrap style="margin-bottom: 8px">
            <ElButton size="small" @click="setAllBatchSlots('on')">
              全部開啟
            </ElButton>
            <ElButton size="small" @click="setAllBatchSlots('off')">
              全部關閉
            </ElButton>
            <ElButton size="small" @click="setAllBatchSlots('keep')">
              全部不變更
            </ElButton>
          </ElSpace>
          <div class="batch-slot-grid">
            <div v-for="slot in slotKeys" :key="slot" class="batch-slot-row">
              <div class="batch-slot-label">{{ slot }}</div>
              <ElRadioGroup v-model="batchSlotStates[slot]" size="small">
                <ElRadio value="on">開</ElRadio>
                <ElRadio value="off">關</ElRadio>
                <ElRadio value="keep">不變</ElRadio>
              </ElRadioGroup>
            </div>
          </div>
        </div>
      </div>
      <template #footer>
        <ElButton @click="batchOpen = false">取消</ElButton>
        <ElButton type="primary" :loading="batchSaving" @click="applyBatch">
          套用
        </ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<style scoped>
.slot-grid {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 6px;
}

.slot-checkbox {
  width: 100%;
  margin-right: 0;
}

.slot-cell {
  padding: 1px;
  user-select: none;
  border-radius: 4px;
  transition: box-shadow 0.12s ease;
}

.slot-cell--selected {
  background-color: var(--el-color-primary-light-9);
  box-shadow: inset 0 0 0 2px var(--el-color-primary);
}

.slot-tip {
  padding: 6px 10px;
  margin-top: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  background-color: var(--el-fill-color-light);
  border-left: 3px solid var(--el-color-primary);
  border-radius: 4px;
}

.slot-tip kbd {
  display: inline-block;
  padding: 1px 6px;
  margin: 0 2px;
  font-family: ui-monospace, SFMono-Regular, monospace;
  font-size: 11px;
  color: var(--el-text-color-primary);
  background-color: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-bottom-width: 2px;
  border-radius: 3px;
}

.batch-section-title {
  margin-bottom: 6px;
  font-weight: 600;
}

.batch-hint {
  margin-left: 8px;
  font-size: 12px;
  font-weight: normal;
  color: #909399;
}

.batch-slot-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px 16px;
  max-height: 420px;
  padding: 4px;
  overflow-y: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.batch-slot-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.batch-slot-label {
  width: 56px;
  font-variant-numeric: tabular-nums;
}
</style>

<style>
.slot-range-bar {
  position: fixed;
  bottom: 24px;
  left: 50%;
  z-index: 2000;
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 10px 16px;
  font-size: 13px;
  background-color: var(--el-bg-color-overlay);
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  box-shadow: 0 6px 24px rgb(0 0 0 / 15%);
  transform: translateX(-50%);
}

.slot-range-bar__count {
  color: var(--el-text-color-primary);
}

.slot-range-bar__hint {
  margin-left: 4px;
  font-size: 11px;
  color: var(--el-text-color-secondary);
}
</style>
