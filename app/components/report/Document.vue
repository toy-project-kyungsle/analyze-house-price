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
  gap: 20px;
}
</style>
