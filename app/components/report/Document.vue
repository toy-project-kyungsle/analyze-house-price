<!-- 보고서 한 편. 입력 상태를 만들고(provideReport) 가이드 순서대로 파트를 늘어놓는다. -->
<script setup lang="ts">
import type { Complex } from '#shared/types';

const props = defineProps<{ complex: Complex; updatedAt: string }>();

const { draft, reset } = useReportDraft(props.complex.key, props.complex.name);
const nowYm = computed(() => props.updatedAt.replace(/-/g, '').slice(0, 6));
provideReport(props.complex, draft, nowYm);
</script>

<template>
  <article class="document">
    <ReportToolbar :updated-at="updatedAt" @reset="reset" />
    <ReportCover />
    <ReportLocation />
    <ReportReturns />
    <ReportConclusion />
  </article>
</template>

<style scoped>
.document {
  display: grid;
  /* 열 폭을 정하지 않으면 안쪽 표·입력칸의 최소 폭만큼 보고서 전체가 화면보다 넓어진다(휴대폰에서 가로 스크롤) */
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
}
</style>
