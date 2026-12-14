<script lang="ts" setup>
import type { FormInstance, FormRules } from 'element-plus';

import type { Plan, PlanCreateInput, PlanUpdateInput } from '#/api/plans';
import type { RoomType } from '#/api/room-types';

import { computed, reactive, ref, watch } from 'vue';

import { useUserStore } from '@vben/stores';

import {
  ElAlert,
  ElButton,
  ElCard,
  ElCheckbox,
  ElCheckboxGroup,
  ElDialog,
  ElForm,
  ElFormItem,
  ElInput,
  ElInputNumber,
  ElMessage,
  ElMessageBox,
  ElOption,
  ElPopconfirm,
  ElSelect,
  ElSwitch,
  ElTable,
  ElTableColumn,
  ElTag,
} from 'element-plus';

import {
  plansApi,
  PMS_SLOTS_MANAGED_HINT,
  QK_DURATION_OPTIONS,
  WEEKDAY_LABELS,
} from '#/api/plans';
import { roomTypesApi } from '#/api/room-types';
import ImageUpload from '#/components/ImageUpload.vue';
import { useHotelStore } from '#/store/hotel';

defineOptions({ name: 'SettingsPlansPage' });

const hotelStore = useHotelStore();
const userStore = useUserStore();
/** 封存／復原只開放超級管理員；後端也用 superAdminCheck 擋 */
const isSuperAdmin = computed(
  () => userStore.userInfo?.roles?.includes('superAdmin') === true,
);
/** 已封存的專案預設收起來，按「顯示已封存」才列出 */
const showArchived = ref(false);

const rows = ref<Plan[]>([]);
const roomTypes = ref<RoomType[]>([]);
const loading = ref(false);
const saving = ref(false);
const dialogOpen = ref(false);
const editingId = ref('');

const formRef = ref<FormInstance>();
const blankForm = (): PlanCreateInput & {
  disable: boolean;
  disabledWeekdays: number[];
} => ({
  disable: false,
  disabledWeekdays: [],
  flyKioskPlanId: '',
  flyKioskRoomTypeId: '',
  imagePath: '',
  planName: '',
  roomTypeId: '',
  sequence: '',
  weekendListPrice: 0,
  weekendPrice: 0,
  weekendQkDuration: 180,
  weekListPrice: 0,
  weekPrice: 0,
  weekQkDuration: 180,
});
const form = reactive<ReturnType<typeof blankForm>>(blankForm());

const rules: FormRules = {
  planName: [{ message: '請輸入方案名稱', required: true, trigger: 'blur' }],
  roomTypeId: [{ message: '請選擇房型', required: true, trigger: 'change' }],
  weekPrice: [{ message: '請輸入周間售價', required: true, trigger: 'blur' }],
  weekendPrice: [
    { message: '請輸入周末售價', required: true, trigger: 'blur' },
  ],
};

const currentHotelId = computed(() => hotelStore.currentHotelId);
/** 旅館沒開 Fly Kiosk PMS 串接時，不顯示 Fly Kiosk 對應欄位（存檔時原值照送，不會被清掉）。 */
const flyKioskEnabled = computed(
  () => hotelStore.currentHotelMeta?.flyKioskApi?.enabled === true,
);
/**
 * 休息價格由浮逸後台的休息價格表提供的旅館（後端收到 PMS 價格推送時設 flyKioskApi.pmsRestPrices）：
 * 售價和休息時間由 PMS 依入住時間決定，這裡只能看（後端也會擋）；定價（劃線價）照常可以改。
 */
const pmsPriced = computed(
  () => hotelStore.currentHotelMeta?.flyKioskApi?.pmsRestPrices === true,
);
const PMS_PRICED_HINT = '價格由浮逸後台的休息價格表提供';
const archivedCount = computed(
  () => rows.value.filter((r) => r.archived === true).length,
);
/** 販售／停售中的在上面，封存的排最後 */
const visibleRows = computed(() => {
  const active = rows.value.filter((r) => r.archived !== true);
  if (!showArchived.value) return active;
  return [...active, ...rows.value.filter((r) => r.archived === true)];
});
const PMS_STOPPED_HINT =
  'PMS 停賣中，請到浮逸後台的「房型、房號與方案」按「恢復販售」';
const editingPmsStopped = computed(
  () =>
    !!editingId.value &&
    rows.value.find((r) => r.id === editingId.value)?.pmsStopped === true,
);
/** 可入住時段由浮逸 PMS 管：停售星期不能改（後端也不會存） */
const editingPmsSlotsManaged = computed(
  () =>
    !!editingId.value &&
    rows.value.find((r) => r.id === editingId.value)?.pmsSlotsManaged === true,
);
const editingArchived = computed(
  () =>
    !!editingId.value &&
    rows.value.find((r) => r.id === editingId.value)?.archived === true,
);
const roomTypeMap = computed(() => {
  const map: Record<string, RoomType> = {};
  for (const rt of roomTypes.value) map[rt.id] = rt;
  return map;
});
const roomTypeOptions = computed(() =>
  roomTypes.value.map((rt) => ({ label: rt.RoomTypeName, value: rt.id })),
);

function resetForm(): void {
  editingId.value = '';
  Object.assign(form, blankForm());
  formRef.value?.clearValidate();
}

/**
 * 重新抓列表。`keepRows` 用在改狀態／儲存／刪除之後：不清空表格、不蓋 loading，
 * 表格高度不會瞬間歸零，畫面就不會跳回最上面。切換旅館時才整個清空重抓。
 */
async function load({ keepRows = false } = {}): Promise<void> {
  const hotelId = currentHotelId.value;
  if (!keepRows) {
    rows.value = [];
    roomTypes.value = [];
  }
  if (!hotelId) return;
  if (!keepRows) loading.value = true;
  try {
    const [plans, rts] = await Promise.all([
      plansApi.list({ hotelId }),
      roomTypesApi.list({ hotelId }),
    ]);
    if (currentHotelId.value !== hotelId) return;
    rows.value = plans;
    roomTypes.value = rts;
  } finally {
    loading.value = false;
  }
}

function openCreate(): void {
  resetForm();
  dialogOpen.value = true;
}

function openEdit(row: Plan): void {
  editingId.value = row.id;
  Object.assign(form, {
    disable: row.disable,
    disabledWeekdays: [...(row.disabledWeekdays ?? [])],
    flyKioskPlanId: row.flyKioskPlanId ?? '',
    flyKioskRoomTypeId: row.flyKioskRoomTypeId ?? '',
    imagePath: row.imagePath ?? '',
    planName: row.planName,
    roomTypeId: row.roomTypeId ?? '',
    sequence: row.sequence ?? '',
    weekendListPrice: row.weekendListPrice,
    weekendPrice: row.weekendPrice,
    weekendQkDuration: row.weekendQkDuration || 180,
    weekListPrice: row.weekListPrice,
    weekPrice: row.weekPrice,
    weekQkDuration: row.weekQkDuration || 180,
  });
  dialogOpen.value = true;
}

/** 房型 select 變動時，從 roomType 抓 flyKioskRoomTypeId 自動填回 plan（對齊舊 onRoomTypeSelectChange） */
function onRoomTypeChange(roomTypeId: string): void {
  const rt = roomTypeMap.value[roomTypeId];
  form.flyKioskRoomTypeId = rt?.flyKioskRoomTypeId ?? '';
}

async function save(): Promise<void> {
  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid) return;
  saving.value = true;
  try {
    const payload: PlanCreateInput = {
      disable: form.disable,
      // 可入住時段由 PMS 管的專案不送停售星期（後端也不會存）
      disabledWeekdays: editingPmsSlotsManaged.value
        ? undefined
        : [...form.disabledWeekdays],
      flyKioskPlanId: form.flyKioskPlanId?.trim() || undefined,
      flyKioskRoomTypeId: form.flyKioskRoomTypeId?.trim() || undefined,
      imagePath: form.imagePath?.trim() || undefined,
      planName: form.planName,
      roomTypeId: form.roomTypeId,
      sequence: form.sequence?.trim() || undefined,
      weekendListPrice: form.weekendListPrice,
      weekendPrice: form.weekendPrice,
      weekendQkDuration: form.weekendQkDuration,
      weekListPrice: form.weekListPrice,
      weekPrice: form.weekPrice,
      weekQkDuration: form.weekQkDuration,
    };
    if (editingId.value) {
      const update: PlanUpdateInput = { ...payload };
      // PMS 提供價格的旅館：售價／休息時間不送（後端會擋修改），避免表單預設值被當成修改。
      if (pmsPriced.value) {
        delete update.weekPrice;
        delete update.weekendPrice;
        delete update.weekQkDuration;
        delete update.weekendQkDuration;
      }
      await plansApi.update(editingId.value, update);
      ElMessage.success('方案已更新');
    } else {
      await plansApi.create(payload);
      ElMessage.success('方案已新增');
    }
    dialogOpen.value = false;
    await load({ keepRows: true });
  } finally {
    saving.value = false;
  }
}

async function remove(row: Plan): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `確定刪除方案「${row.planName}」？將同步從關聯房型移除。`,
      '刪除確認',
      { cancelButtonText: '取消', confirmButtonText: '刪除', type: 'warning' },
    );
  } catch {
    return;
  }
  try {
    await plansApi.delete(row.id);
    ElMessage.success('方案已刪除');
    await load({ keepRows: true });
  } catch {
    // request interceptor toasts errors already
    // （還有未入住訂單時後端回「不能刪除，請改用封存」）
  }
}

async function setArchived(row: Plan, archived: boolean): Promise<void> {
  try {
    await ElMessageBox.confirm(
      archived
        ? `封存「${row.planName}」？封存後會停售、開關鎖住，只有超級管理員能復原。舊訂單照常顯示這個專案名稱。`
        : `復原「${row.planName}」？復原後仍是停售，要販售請再打開狀態開關。`,
      archived ? '封存專案' : '復原專案',
      {
        cancelButtonText: '取消',
        confirmButtonText: archived ? '封存' : '復原',
        type: 'warning',
      },
    );
  } catch {
    return;
  }
  try {
    const updated = await plansApi.archive(row.id, archived);
    // 直接改這一列，不重抓整張表（重抓會讓畫面跳回最上面）
    row.archived = updated?.archived ?? archived;
    row.archivedAt = updated?.archivedAt;
    row.archivedBy = updated?.archivedBy;
    if (archived) row.disable = true;
    ElMessage.success(archived ? '已封存' : '已復原（仍為停售）');
  } catch {
    // toast handled
  }
}

async function toggleStatus(row: Plan, enabled: boolean): Promise<void> {
  try {
    const res = await plansApi.updateStatus(row.id, enabled);
    // 直接改這一列，不重抓整張表（重抓會讓畫面跳回最上面）
    row.disable = res?.disable ?? !enabled;
    ElMessage.success(enabled ? '已啟用' : '已停售');
  } catch {
    // toast handled
  }
}

function durationLabel(minutes: number): string {
  const opt = QK_DURATION_OPTIONS.find((o) => o.value === minutes);
  return opt?.label ?? `${minutes} 分鐘`;
}

function roomTypeName(roomTypeId: string): string {
  return roomTypeMap.value[roomTypeId]?.RoomTypeName ?? roomTypeId;
}

function formatPrice(n: number): string {
  return n > 0 ? `NT$ ${n.toLocaleString('zh-TW')}` : '-';
}

watch(currentHotelId, () => void load(), { immediate: true });
</script>

<template>
  <div class="p-4">
    <ElCard>
      <template #header>
        <div class="flex items-center justify-between">
          <span>
            專案 —
            {{ hotelStore.currentHotelMeta?.hotelName ?? currentHotelId }}
          </span>
          <div class="flex items-center gap-3">
            <ElCheckbox v-if="archivedCount > 0" v-model="showArchived">
              顯示已封存（{{ archivedCount }}）
            </ElCheckbox>
            <ElButton type="primary" @click="openCreate">新增方案</ElButton>
          </div>
        </div>
      </template>
      <ElAlert
        v-if="pmsPriced"
        class="pms-priced-alert"
        type="info"
        :closable="false"
        show-icon
        :title="PMS_PRICED_HINT"
        description="客人看到和付的價格、可休息時間，依入住時間由浮逸後台的休息價格表決定，下面的周間／周末售價與休息時間不會用到。要調整請到浮逸後台。"
      />
      <ElTable
        v-loading="loading"
        :data="visibleRows"
        :row-class-name="
          ({ row }) => ((row as Plan).archived ? 'plan-archived-row' : '')
        "
        border
        row-key="id"
      >
        <ElTableColumn label="方案名稱" prop="planName" min-width="220">
          <template #default="{ row }">
            <div>
              {{ (row as Plan).planName }}
              <ElTag
                v-if="(row as Plan).archived"
                size="small"
                type="info"
                style="margin-left: 6px"
              >
                已封存
              </ElTag>
            </div>
            <div
              v-if="(row as Plan).sequence"
              style="font-size: 12px; color: #888"
            >
              sequence: {{ (row as Plan).sequence }}
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="房型" width="120">
          <template #default="{ row }">
            {{ roomTypeName((row as Plan).roomTypeId) }}
          </template>
        </ElTableColumn>
        <ElTableColumn label="周間售價" width="140" align="right">
          <template #default="{ row }">
            {{ formatPrice((row as Plan).weekPrice) }}
            <div
              v-if="(row as Plan).weekListPrice > (row as Plan).weekPrice"
              style="
                font-size: 12px;
                color: #888;
                text-decoration: line-through;
              "
            >
              {{ formatPrice((row as Plan).weekListPrice) }}
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="周末售價" width="140" align="right">
          <template #default="{ row }">
            {{ formatPrice((row as Plan).weekendPrice) }}
            <div
              v-if="(row as Plan).weekendListPrice > (row as Plan).weekendPrice"
              style="
                font-size: 12px;
                color: #888;
                text-decoration: line-through;
              "
            >
              {{ formatPrice((row as Plan).weekendListPrice) }}
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="周間休息" width="120" align="center">
          <template #default="{ row }">
            {{ durationLabel((row as Plan).weekQkDuration) }}
          </template>
        </ElTableColumn>
        <ElTableColumn label="周末休息" width="120" align="center">
          <template #default="{ row }">
            {{ durationLabel((row as Plan).weekendQkDuration) }}
          </template>
        </ElTableColumn>
        <ElTableColumn label="狀態" width="110" align="center">
          <template #default="{ row }">
            <ElSwitch
              :disabled="
                (row as Plan).archived === true ||
                (row as Plan).pmsStopped === true
              "
              :model-value="!(row as Plan).disable"
              :title="
                (row as Plan).archived
                  ? '已封存，只有超級管理員能復原'
                  : (row as Plan).pmsStopped
                    ? PMS_STOPPED_HINT
                    : ''
              "
              @change="(v) => toggleStatus(row as Plan, v as boolean)"
            />
            <ElTag
              v-if="(row as Plan).pmsStopped"
              :title="PMS_STOPPED_HINT"
              size="small"
              type="warning"
            >
              PMS 停賣
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn
          label="操作"
          :width="isSuperAdmin ? 230 : 160"
          align="center"
          fixed="right"
        >
          <template #default="{ row }">
            <ElButton size="small" @click="openEdit(row as Plan)">
              編輯
            </ElButton>
            <ElButton
              v-if="isSuperAdmin"
              size="small"
              :type="(row as Plan).archived ? 'success' : 'warning'"
              plain
              @click="setArchived(row as Plan, !(row as Plan).archived)"
            >
              {{ (row as Plan).archived ? '復原' : '封存' }}
            </ElButton>
            <ElPopconfirm
              cancel-button-text="取消"
              confirm-button-text="刪除"
              title="確認刪除？"
              @confirm="remove(row as Plan)"
            >
              <template #reference>
                <ElButton size="small" type="danger">刪除</ElButton>
              </template>
            </ElPopconfirm>
          </template>
        </ElTableColumn>
      </ElTable>
    </ElCard>

    <ElDialog
      v-model="dialogOpen"
      :close-on-click-modal="false"
      :title="editingId ? '編輯方案' : '新增方案'"
      width="680"
    >
      <ElForm
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="140"
        @submit.prevent
      >
        <ElFormItem label="方案名稱" prop="planName">
          <ElInput v-model="form.planName" placeholder="例如：休息 3 小時" />
        </ElFormItem>
        <ElFormItem label="房型" prop="roomTypeId">
          <ElSelect
            v-model="form.roomTypeId"
            placeholder="選擇房型"
            style="width: 100%"
            @change="onRoomTypeChange"
          >
            <ElOption
              v-for="opt in roomTypeOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </ElSelect>
        </ElFormItem>
        <ElFormItem v-if="flyKioskEnabled" label="Fly Kiosk Room Type ID">
          <ElInput
            v-model="form.flyKioskRoomTypeId"
            placeholder="由房型自動帶入"
            readonly
          />
        </ElFormItem>
        <ElFormItem v-if="flyKioskEnabled" label="Fly Kiosk Plan ID">
          <ElInput
            v-model="form.flyKioskPlanId"
            placeholder="（選填，PMS 對應）"
          />
        </ElFormItem>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px">
          <ElFormItem label="周間售價" prop="weekPrice">
            <ElInputNumber
              v-model="form.weekPrice"
              :disabled="pmsPriced"
              :min="0"
              style="width: 100%"
            />
          </ElFormItem>
          <ElFormItem label="周間定價">
            <ElInputNumber
              v-model="form.weekListPrice"
              :min="0"
              style="width: 100%"
            />
          </ElFormItem>
          <ElFormItem label="周末售價" prop="weekendPrice">
            <ElInputNumber
              v-model="form.weekendPrice"
              :disabled="pmsPriced"
              :min="0"
              style="width: 100%"
            />
          </ElFormItem>
          <ElFormItem label="周末定價">
            <ElInputNumber
              v-model="form.weekendListPrice"
              :min="0"
              style="width: 100%"
            />
          </ElFormItem>
          <ElFormItem label="周間休息時間">
            <ElSelect
              v-model="form.weekQkDuration"
              :disabled="pmsPriced"
              style="width: 100%"
            >
              <ElOption
                v-for="opt in QK_DURATION_OPTIONS"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
              />
            </ElSelect>
          </ElFormItem>
          <ElFormItem label="周末休息時間">
            <ElSelect
              v-model="form.weekendQkDuration"
              :disabled="pmsPriced"
              style="width: 100%"
            >
              <ElOption
                v-for="opt in QK_DURATION_OPTIONS"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
              />
            </ElSelect>
          </ElFormItem>
        </div>
        <div v-if="pmsPriced" class="form-hint pms-priced-hint">
          {{ PMS_PRICED_HINT }}（售價與休息時間不能在這裡改）
        </div>
        <ElFormItem label="此方案週幾不適用">
          <ElCheckboxGroup
            v-model="form.disabledWeekdays"
            :disabled="editingPmsSlotsManaged"
          >
            <ElCheckbox
              v-for="d in WEEKDAY_LABELS"
              :key="d.value"
              :label="d.label"
              :value="d.value"
            />
          </ElCheckboxGroup>
          <div v-if="editingPmsSlotsManaged" class="form-hint">
            {{ PMS_SLOTS_MANAGED_HINT }}
          </div>
        </ElFormItem>
        <ElFormItem label="排序（數字小的排前面）">
          <ElInput
            v-model="form.sequence"
            placeholder="（選填，數字字串，影響列表排序）"
          />
        </ElFormItem>
        <ElFormItem label="圖片">
          <div v-if="editingId">
            <ImageUpload
              v-model="form.imagePath"
              :upload="
                (file) =>
                  plansApi.uploadPhoto(editingId, file).then((r) => r.url)
              "
              :width="305"
              :height="175"
            />
          </div>
          <div v-else class="form-hint">建立方案後即可上傳圖片</div>
        </ElFormItem>
        <ElFormItem label="狀態">
          <ElSwitch
            v-model="form.disable"
            :disabled="editingArchived || editingPmsStopped"
            active-text="停售"
            inactive-text="販售中"
            inline-prompt
            :active-value="true"
            :inactive-value="false"
          />
          <ElTag
            :type="form.disable ? 'info' : 'success'"
            size="small"
            style="margin-left: 8px"
          >
            {{ form.disable ? '停售' : '販售中' }}
          </ElTag>
          <span
            v-if="editingArchived"
            class="form-hint"
            style="margin-left: 8px"
          >
            已封存，只有超級管理員能復原
          </span>
          <span
            v-else-if="editingPmsStopped"
            class="form-hint"
            style="margin-left: 8px"
          >
            {{ PMS_STOPPED_HINT }}
          </span>
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="dialogOpen = false">取消</ElButton>
        <ElButton type="primary" :loading="saving" @click="save">儲存</ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<style scoped>
:deep(.plan-archived-row) {
  color: var(--el-text-color-secondary);
}

.form-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.pms-priced-alert {
  margin-bottom: 12px;
}

.pms-priced-hint {
  margin: -6px 0 16px 140px;
}
</style>
