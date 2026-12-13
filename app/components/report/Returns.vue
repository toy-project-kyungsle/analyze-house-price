<!--
  PART2 수익률 분석(2주차). 실거래가로 전고점·전저점·현재를 자동으로 찾아 채운다.
  시점은 차트에서 직접 고를 수 있고, 시세는 네이버 호가 등으로 고칠 수 있다.
-->
<script setup lang="ts">
import { PICK_RADIUS, pointAt } from '#shared/market';
import { ymLabel } from '#shared/month';
import type { YM } from '#shared/types';

const { draft, view, selectArea, pickMonth, clearPicks } = useReport();
const toast = useToast();
const picking = ref<'peak' | 'trough' | null>(null);
const PICK_NAME = { peak: '전고점', trough: '전저점' } as const;

const hasPicks = computed(() => Object.keys(draft.value.returns.picks).length > 0);

function onPick(kind: 'peak' | 'trough', ym: YM) {
  if (!pointAt(view.value.type.S, view.value.type.J, ym, PICK_RADIUS)) {
    toast.show(`${ymLabel(ym)} 앞뒤 ${PICK_RADIUS}개월 안에 매매 거래가 없어요`);
    return;
  }
  picking.value = null;
  pickMonth(kind, ym);
  toast.show(`${PICK_NAME[kind]}을 ${ymLabel(ym)}로 바꿨어요`);
}

function autoPicks() {
  picking.value = null;
  clearPicks();
  toast.show('자동으로 찾은 시점으로 되돌렸어요');
}

useKeydown('Escape', () => (picking.value = null));
</script>

<template>
  <ReportPart :part="2" :week="2" title="수익률 분석">
    <ReportAreaPicker :types="view.complex.types" :selected="view.type" @select="(t) => selectArea(String(t.area))" />

    <ReportWarnings :warnings="view.analysis.warnings" />

    <ReportItem title="5년 간 시세 흐름" basis="월평균 실거래가">
      <div class="pick-tools no-print">
        <button
          v-for="k in (['peak', 'trough'] as const)"
          :key="k"
          type="button"
          class="btn btn--sm"
          :class="{ 'is-active': picking === k }"
          :aria-pressed="picking === k"
          @click="picking = picking === k ? null : k"
        >
          <ReportMarker :kind="k" />
          {{ picking === k ? '차트에서 달을 누르세요' : `${PICK_NAME[k]} 직접 고르기` }}
        </button>
        <button v-if="hasPicks" type="button" class="btn btn--sm btn--ghost" @click="autoPicks">자동으로 되돌리기</button>
      </div>
      <ReportPriceChart :type="view.type" :analysis="view.analysis" :picking="picking" @pick="onPick" />
    </ReportItem>

    <ReportPriceHistory />
    <ReportCalculator />

    <FormNote
      v-model="draft.returns.reflection"
      label="수익률 분석 후 나의 생각과 느낀점"
      placeholder="예) 저점 매수와 고점 매수의 수익 차이를 보고 싸게 사는 것이 중요하다는 생각이 들었다."
    />
  </ReportPart>
</template>

<style scoped>
.pick-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
</style>
