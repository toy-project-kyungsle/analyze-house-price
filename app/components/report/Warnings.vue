<!-- 계산 결과를 믿기 어려운 경우를 알려 준다(거래가 없거나 오래됨, 1건짜리 시점). -->
<script setup lang="ts">
import type { Warning } from '#shared/market';
import { ymLabel } from '#shared/month';

const props = defineProps<{ warnings: Warning[] }>();

const messages = computed(() =>
  props.warnings.map((w) => {
    switch (w.code) {
      case 'no-sale':
        return '2021년 이후 이 평형의 매매 거래가 없어 수익률을 계산할 수 없어요.';
      case 'stale':
        return `마지막 매매가 ${ymLabel(w.ym)}(${w.months}개월 전)이에요. 현재 시세는 네이버 부동산 호가로 고쳐 주세요.`;
      case 'thin-peak':
        return `전고점(${ymLabel(w.ym)})이 거래 1건이에요. 차트에서 다른 달을 골라도 돼요.`;
      case 'thin-trough':
        return `전저점(${ymLabel(w.ym)})이 거래 1건이에요. 차트에서 다른 달을 골라도 돼요.`;
    }
  }),
);
</script>

<template>
  <ul v-if="messages.length" class="warnings no-print">
    <li v-for="m in messages" :key="m">{{ m }}</li>
  </ul>
</template>

<style scoped>
.warnings {
  display: grid;
  gap: 4px;
  margin: 0;
  padding: 12px 14px 12px 32px;
  border-radius: var(--radius-sm);
  background: var(--edited-soft);
  color: var(--edited);
  font-size: 13px;
  font-weight: 600;
}
</style>
