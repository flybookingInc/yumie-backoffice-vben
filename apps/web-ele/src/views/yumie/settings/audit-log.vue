<script lang="ts" setup>
import type { AuditLogEntry } from '#/api/audit-logs';

import { computed, ref, watch } from 'vue';

import { useUserStore } from '@vben/stores';

import {
  ElAlert,
  ElButton,
  ElCard,
  ElCheckbox,
  ElDatePicker,
  ElInput,
  ElOption,
  ElSelect,
  ElSpace,
  ElTable,
  ElTableColumn,
  ElTag,
} from 'element-plus';

import { auditLogsApi } from '#/api/audit-logs';
import { useHotelStore } from '#/store/hotel';

import {
  actorLabel,
  detailLines,
  matchesKeyword,
  shortDevice,
  targetLabel,
} from './audit-log-utils';

defineOptions({ name: 'SettingsAuditLog' });

const hotelStore = useHotelStore();
const userStore = useUserStore();
const isSuperAdmin = computed(
  () => userStore.userInfo?.roles?.includes('superAdmin') === true,
);

const rows = ref<AuditLogEntry[]>([]);
const truncated = ref(false);
const loading = ref(false);
const allHotels = ref(false);
const actorFilter = ref('');
const actionFilter = ref('');
const keyword = ref('');

function todayTaipei(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Taipei' });
}
function offsetTaipei(days: number): string {
  const d = new Date(`${todayTaipei()}T00:00:00+08:00`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Taipei' });
}

const range = ref<[string, string]>([offsetTaipei(-6), todayTaipei()]);
const currentHotelId = computed(() => hotelStore.currentHotelId);

function formatTime(iso: null | string): string {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('zh-TW', {
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
    minute: '2-digit',
    month: '2-digit',
    second: '2-digit',
    timeZone: 'Asia/Taipei',
    year: 'numeric',
  });
}

async function load(): Promise<void> {
  const hotelId = currentHotelId.value;
  rows.value = [];
  truncated.value = false;
  if (!hotelId && !allHotels.value) return;
  const [from, to] = range.value;
  if (!from || !to) return;
  loading.value = true;
  try {
    const result = await auditLogsApi.list({
      from,
      to,
      ...(allHotels.value && isSuperAdmin.value
        ? { allHotels: '1' as const }
        : {}),
    });
    if (!allHotels.value && currentHotelId.value !== hotelId) return;
    rows.value = result.items;
    truncated.value = result.truncated;
  } finally {
    loading.value = false;
  }
}

watch([currentHotelId, range, allHotels], () => void load(), {
  immediate: true,
});

const actorOptions = computed(() =>
  [...new Set(rows.value.map((r) => actorLabel(r)))].toSorted(),
);
const actionOptions = computed(() =>
  [...new Set(rows.value.map((r) => r.action))].toSorted(),
);

const filtered = computed(() =>
  rows.value.filter(
    (r) =>
      (!actorFilter.value || actorLabel(r) === actorFilter.value) &&
      (!actionFilter.value || r.action === actionFilter.value) &&
      matchesKeyword(r, keyword.value),
  ),
);

const asRow = (row: unknown) => row as AuditLogEntry;
</script>

<template>
  <div class="grid gap-4 p-4">
    <ElCard>
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span>
            操作紀錄 —
            {{
              allHotels
                ? '全部旅館'
                : (hotelStore.currentHotelMeta?.hotelName ?? currentHotelId)
            }}
          </span>
          <ElSpace wrap>
            <ElCheckbox v-if="isSuperAdmin" v-model="allHotels">
              全部旅館（含登入）
            </ElCheckbox>
            <ElDatePicker
              v-model="range"
              type="daterange"
              value-format="YYYY-MM-DD"
              range-separator="至"
              start-placeholder="起始日期"
              end-placeholder="結束日期"
              :clearable="false"
              style="width: 280px"
            />
            <ElButton type="primary" :loading="loading" @click="load">
              查詢
            </ElButton>
          </ElSpace>
        </div>
      </template>

      <div class="mb-3 flex flex-wrap gap-2">
        <ElSelect
          v-model="actorFilter"
          clearable
          filterable
          placeholder="全部帳號"
          style="width: 280px"
        >
          <ElOption v-for="a in actorOptions" :key="a" :label="a" :value="a" />
        </ElSelect>
        <ElSelect
          v-model="actionFilter"
          clearable
          filterable
          placeholder="全部動作"
          style="width: 200px"
        >
          <ElOption v-for="a in actionOptions" :key="a" :label="a" :value="a" />
        </ElSelect>
        <ElInput
          v-model="keyword"
          clearable
          placeholder="搜尋訂單編號、專案、IP…"
          style="width: 240px"
        />
        <span class="self-center text-sm text-gray-500">
          共 {{ filtered.length }} 筆
        </span>
      </div>

      <ElAlert
        v-if="truncated"
        class="mb-3"
        type="warning"
        :closable="false"
        title="紀錄超過 1000 筆，只顯示最新 1000 筆，請縮小日期範圍"
      />

      <ElTable v-loading="loading" :data="filtered" border row-key="id">
        <ElTableColumn type="expand">
          <template #default="{ row }">
            <div class="grid gap-1 px-6 py-2 text-sm">
              <div>路徑：{{ asRow(row).method }} {{ asRow(row).path }}</div>
              <div v-if="asRow(row).result">
                回應編號：{{ JSON.stringify(asRow(row).result) }}
              </div>
              <div v-if="asRow(row).message">
                訊息：{{ asRow(row).message }}
              </div>
              <div>裝置：{{ asRow(row).userAgent || '—' }}</div>
              <div v-if="asRow(row).detail" class="mt-1">
                <div class="font-medium">送出的內容：</div>
                <pre class="whitespace-pre-wrap break-all">{{
                  detailLines(asRow(row).detail).join('\n')
                }}</pre>
              </div>
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="時間" width="180">
          <template #default="{ row }">
            {{ formatTime(asRow(row).at) }}
          </template>
        </ElTableColumn>
        <ElTableColumn v-if="allHotels" label="旅館" width="140">
          <template #default="{ row }">
            {{ asRow(row).hotelId || '—' }}
          </template>
        </ElTableColumn>
        <ElTableColumn label="帳號" min-width="220">
          <template #default="{ row }">
            {{ actorLabel(asRow(row)) }}
            <ElTag
              v-if="asRow(row).actorType !== 'staff'"
              size="small"
              type="info"
            >
              {{ asRow(row).actorType === 'system' ? '系統' : '合作夥伴' }}
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="動作" min-width="150">
          <template #default="{ row }">
            {{ asRow(row).action }}
          </template>
        </ElTableColumn>
        <ElTableColumn label="對象" min-width="200">
          <template #default="{ row }">
            {{ targetLabel(asRow(row)) }}
          </template>
        </ElTableColumn>
        <ElTableColumn label="內容摘要" min-width="240">
          <template #default="{ row }">
            <div
              v-for="line in detailLines(asRow(row).detail, 3)"
              :key="line"
              class="truncate text-xs"
            >
              {{ line }}
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="結果" width="90">
          <template #default="{ row }">
            <ElTag :type="asRow(row).success ? 'success' : 'danger'">
              {{ asRow(row).success ? '成功' : '失敗' }}
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="IP／裝置" min-width="170">
          <template #default="{ row }">
            <div class="text-xs">{{ asRow(row).ip || '—' }}</div>
            <div class="text-xs text-gray-500">
              {{ shortDevice(asRow(row).userAgent) }}
            </div>
          </template>
        </ElTableColumn>
      </ElTable>
    </ElCard>
  </div>
</template>
