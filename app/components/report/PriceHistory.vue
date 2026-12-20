<!--
  2) 5년 간 시세 변화. 현재·고점·저점의 매매가와 전세가.
  실거래 평균으로 채워 두고, 네이버 부동산 호가가 다르면 고칠 수 있다. 고친 값은 수익률 계산에도 쓰인다.
-->
<script setup lang="ts">
import { ymLabel } from '#shared/month';
import type { PointKey } from '#shared/report/draft';
import { POINT_KEYS } from '#shared/report/prices';

const { draft, view, setPrice } = useReport();
const prices = computed(() => draft.value.returns.prices);

const NAMES: Record<PointKey, string> = { current: '현재 시세', peak: '5년 내 고점 매입시', trough: '5년 내 저점 매입시' };

const naverUrl = computed(() => `https://m.land.naver.com/search/result/${encodeURIComponent(view.value.complex.name)}`);
</script>

<template>
  <ReportItem title="5년 간 시세 변화" :basis="`${view.areaLabel} · 전용 ${view.type.area}㎡`">
    <div class="table-wrap">
      <table class="history">
        <thead>
          <tr>
            <th scope="col"><span class="sr-only">시점</span></th>
            <th scope="col">매매</th>
            <th scope="col">전세</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="key in POINT_KEYS" :key="key">
            <th scope="row">
              <span class="when"><ReportMarker :kind="key" />{{ NAMES[key] }}</span>
              <small v-if="view.points[key]" class="muted">{{ ymLabel(view.points[key]!.ym) }} 실거래</small>
            </th>
            <template v-if="view.points[key]">
              <td data-label="매매">
                <FormAmountField
                  :model-value="prices[key]?.sale"
                  :label="`${NAMES[key]} 매매`"
                  :auto="view.points[key]!.auto.sale"
                  @update:model-value="(v) => setPrice(key, 'sale', v)"
                />
              </td>
              <td data-label="전세">
                <FormAmountField
                  :model-value="prices[key]?.jeonse"
                  :label="`${NAMES[key]} 전세`"
                  :auto="view.points[key]!.auto.jeonse"
                  @update:model-value="(v) => setPrice(key, 'jeonse', v)"
                />
              </td>
            </template>
            <td v-else colspan="2" class="muted">이 구간에 매매 거래가 없어요</td>
          </tr>
        </tbody>
      </table>
    </div>
    <template #help>
      시세는
      <a class="link" :href="naverUrl" target="_blank" rel="noopener">네이버 부동산 ↗</a>에 나온 매물 가격을 확인해 고치세요.
      매물이 없으면 가장 최근 실거래가(지금 채워진 값)를 그대로 쓰면 돼요. 금액은 ‘8억 4500’처럼 써도 돼요.
    </template>
  </ReportItem>
</template>

<style scoped>
.table-wrap {
  overflow-x: auto;
}

.history {
  width: 100%;
  min-width: 480px;
  border-collapse: collapse;
}

th,
td {
  padding: 10px 6px;
  border-bottom: 1px solid var(--line);
  vertical-align: top;
  text-align: left;
}

thead th {
  padding-top: 0;
  color: var(--text-3);
  font-size: 13px;
  font-weight: 600;
  text-align: right;
}

tbody th {
  width: 34%;
}

.when {
  display: flex;
  align-items: center;
  gap: 6px;
}

small {
  display: block;
  font-size: 12px;
  font-weight: 500;
}

/* 휴대폰: 표를 옆으로 밀지 않게, 시점 이름을 한 줄에 두고 그 아래 매매·전세 칸을 나란히 둔다 */
@media (max-width: 560px) {
  .history {
    min-width: 0;
  }

  thead {
    display: none;
  }

  tbody tr {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 4px 10px;
    padding: 12px 0;
    border-bottom: 1px solid var(--line);
  }

  tbody th,
  tbody td {
    padding: 0;
    border-bottom: 0;
  }

  tbody th,
  tbody td[colspan] {
    grid-column: 1 / -1;
    width: auto;
  }

  tbody th small {
    display: inline;
    margin-left: 6px;
  }

  td[data-label]::before {
    content: attr(data-label);
    display: block;
    margin-bottom: 2px;
    color: var(--text-3);
    font-size: 12px;
    font-weight: 600;
  }
}
</style>
