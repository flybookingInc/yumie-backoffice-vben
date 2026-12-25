<script lang="ts" setup>
import type { LoyaltyPromo, LoyaltyPromoReport } from '#/api/loyalty-promos';

import { computed, onMounted, ref, watch } from 'vue';

import {
  ElAlert,
  ElButton,
  ElCard,
  ElEmpty,
  ElOption,
  ElSelect,
  ElSpace,
  ElStatistic,
  ElTable,
  ElTableColumn,
  ElTag,
} from 'element-plus';

import { loyaltyPromosApi } from '#/api/loyalty-promos';

import {
  adName,
  buildAdRows,
  buildHotelRows,
  claimTime,
  hotelName,
  percent,
  promoPeriod,
} from './loyalty-promos-utils';

defineOptions({ name: 'ReportsLoyaltyPromosPage' });

const promos = ref<LoyaltyPromo[]>([]);
const selectedId = ref('');
const report = ref<LoyaltyPromoReport | null>(null);
const loading = ref(false);

const selected = computed(
  () => promos.value.find((p) => p.promoId === selectedId.value) ?? null,
);
const hotelRows = computed(() =>
  report.value ? buildHotelRows(report.value) : [],
);
const adRows = computed(() => (report.value ? buildAdRows(report.value) : []));
const recentClaims = computed(() => report.value?.recentClaims ?? []);

function money(n: number): string {
  return n.toLocaleString('zh-TW');
}

async function loadReport(): Promise<void> {
  if (!selectedId.value) return;
  loading.value = true;
  try {
    report.value = await loyaltyPromosApi.report(selectedId.value);
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  promos.value = await loyaltyPromosApi.list();
  selectedId.value =
    promos.value.find((p) => p.active)?.promoId ??
    promos.value[0]?.promoId ??
    '';
});

watch(selectedId, () => void loadReport());
</script>

<template>
  <div class="grid gap-4 p-4">
    <ElCard>
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span>新客活動成效（只有超級管理員看得到）</span>
          <ElSpace>
            <ElSelect
              v-model="selectedId"
              placeholder="選擇活動"
              style="width: 220px"
            >
              <ElOption
                v-for="p in promos"
                :key="p.promoId"
                :label="`${p.label}（${p.promoId}）`"
                :value="p.promoId"
              />
            </ElSelect>
            <ElButton
              type="primary"
              :loading="loading"
              :disabled="!selectedId"
              @click="loadReport"
            >
              重新整理
            </ElButton>
          </ElSpace>
        </div>
      </template>

      <ElEmpty
        v-if="promos.length === 0 && !loading"
        description="還沒有任何活動"
      />
      <div
        v-else-if="selected"
        class="flex flex-wrap items-center gap-2 text-sm"
      >
        <ElTag :type="selected.active ? 'success' : 'info'">
          {{ selected.active ? '進行中' : '已停止' }}
        </ElTag>
        <span>送 {{ selected.points }} 元 Yumie 金，{{ selected.validityDays }}
          天內有效</span>
        <span>｜{{ promoPeriod(selected.startAt, selected.endAt) }}</span>
        <span v-if="selected.hotelIds.length > 0">
          ｜可領館別：{{ selected.hotelIds.map(hotelName).join('、') }}
        </span>
        <span>｜活動連結加上 <code>?promo={{ selected.promoId }}</code></span>
      </div>
    </ElCard>

    <template v-if="report">
      <div class="grid gap-4 md:grid-cols-4">
        <ElCard>
          <ElStatistic title="領取人數" :value="report.claimed" />
          <div class="mt-1 text-xs text-gray-500">
            共發 {{ money(report.pointsGranted) }} 點
          </div>
        </ElCard>
        <ElCard>
          <ElStatistic title="有用點數的人" :value="report.usedClaimants" />
          <div class="mt-1 text-xs text-gray-500">
            佔領取 {{ percent(report.usedClaimants, report.claimed) }}
          </div>
        </ElCard>
        <ElCard>
          <ElStatistic
            title="領點後到館的人"
            :value="report.arrivedClaimants"
          />
          <div class="mt-1 text-xs text-gray-500">
            佔領取
            {{ percent(report.arrivedClaimants, report.claimed) }}，再回來
            {{ report.repeatClaimants }} 人
          </div>
        </ElCard>
        <ElCard>
          <ElStatistic title="帶來營收（元）" :value="report.arrivedRevenue" />
          <div class="mt-1 text-xs text-gray-500">
            {{ report.arrivedOrders }} 張到館訂單，折抵
            {{ money(report.redeemAmount) }} 元
          </div>
        </ElCard>
      </div>

      <ElCard>
        <template #header>活動點數去向</template>
        <div class="grid gap-4 md:grid-cols-3">
          <ElStatistic title="已用掉（點）" :value="report.pointsUsed" />
          <ElStatistic title="還沒用（點）" :value="report.pointsRemaining" />
          <ElStatistic title="過期（點）" :value="report.pointsExpired" />
        </div>
        <ElAlert
          v-if="report.pointsUnknown > 0"
          class="mt-3"
          type="info"
          :closable="false"
          :title="`有 ${report.pointsUnknown} 人的點數紀錄暫時查不到，沒算進上面的點數。`"
        />
        <p class="mt-3 text-xs text-gray-500">
          客人用 Yumie
          金時，系統先扣最早到期的點數，活動點數通常最早到期，所以這裡的「已用掉」就是用在訂單上的活動點數。
          領點後的訂單只算入住時間在領點之後、浮逸各館的訂單（取消的不算）。
        </p>
      </ElCard>

      <ElCard>
        <template #header>來自哪組廣告</template>
        <ElTable :data="adRows" border row-key="adContent">
          <ElTableColumn label="廣告組" prop="adName" min-width="200" />
          <ElTableColumn
            label="領取"
            prop="claimed"
            width="100"
            align="right"
          />
          <ElTableColumn
            label="有用點數"
            prop="usedClaimants"
            width="110"
            align="right"
          />
          <ElTableColumn
            label="到館訂單"
            prop="arrivedOrders"
            width="110"
            align="right"
          />
          <ElTableColumn label="營收（元）" width="130" align="right">
            <template #default="{ row }">
              {{ money(row.arrivedRevenue) }}
            </template>
          </ElTableColumn>
        </ElTable>
        <p class="mt-3 text-xs text-gray-500">
          客人點廣告進來時，系統記下廣告連結上的廣告組（utm_content），領點時一起存。12/25
          以前領的沒有這個紀錄。
        </p>
      </ElCard>

      <ElCard v-if="recentClaims.length > 0">
        <template #header>最近的領取</template>
        <ElTable :data="recentClaims" border max-height="360">
          <ElTableColumn label="領取時間" width="150">
            <template #default="{ row }">
              {{ claimTime(row.grantedAt) }}
            </template>
          </ElTableColumn>
          <ElTableColumn label="館別" width="130">
            <template #default="{ row }">
              {{ hotelName(row.hotelId) }}
            </template>
          </ElTableColumn>
          <ElTableColumn label="廣告組" min-width="200">
            <template #default="{ row }">
              {{ adName(row.adContent) }}
            </template>
          </ElTableColumn>
        </ElTable>
      </ElCard>

      <ElCard>
        <template #header>各館</template>
        <ElTable :data="hotelRows" border row-key="hotelId">
          <ElTableColumn label="館別" prop="hotelName" min-width="140" />
          <ElTableColumn
            label="在這館領取"
            prop="claimed"
            width="120"
            align="right"
          />
          <ElTableColumn
            label="到館訂單"
            prop="arrivedOrders"
            width="120"
            align="right"
          />
          <ElTableColumn label="營收（元）" width="140" align="right">
            <template #default="{ row }">
              {{ money(row.arrivedRevenue) }}
            </template>
          </ElTableColumn>
        </ElTable>
      </ElCard>
    </template>
  </div>
</template>
