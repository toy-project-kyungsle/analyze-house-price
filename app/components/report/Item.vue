<!--
  보고서의 항목 하나(직장, 교통 …). 제목·평가기준·등급을 머리에 두고,
  help 슬롯에는 어디서 어떻게 찾는지(가이드의 '상세 확인 방법')를 넣는다. help는 인쇄하지 않는다.
  criteria(S·A·B·C 기준)는 인쇄에도 나오도록 help 밖에 둔다.
-->
<script setup lang="ts">
import type { Criteria } from '#shared/report/criteria';
import type { Grade } from '#shared/report/grades';

defineProps<{
  title: string;
  basis?: string;
  /** undefined면 등급 칸을 아예 두지 않는다. null이면 '입력하면 매겨져요' */
  grade?: Grade | null;
  criteria?: Criteria;
}>();
</script>

<template>
  <section class="item">
    <header class="head">
      <h3>
        {{ title }}
        <small v-if="basis">{{ basis }}</small>
      </h3>
      <ReportGradeBadge v-if="grade !== undefined" :grade="grade" />
    </header>
    <slot />
    <ReportGradeTable v-if="criteria" :rows="criteria" :active="grade" />
    <div v-if="$slots.help" class="help no-print">
      <slot name="help" />
    </div>
  </section>
</template>

<style scoped>
.item {
  display: grid;
  grid-template-columns: minmax(0, 1fr); /* 안쪽 표가 넓어도 화면 폭을 넘지 않게 */
  gap: 12px;
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

h3 {
  font-size: 17px;
}

small {
  margin-left: 6px;
  color: var(--text-3);
  font-size: 13px;
  font-weight: 500;
}

.help {
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--text-2);
  font-size: 13px;
  line-height: 1.7;
}

.help :deep(ol),
.help :deep(ul) {
  margin: 4px 0 0;
  padding-left: 18px;
}
</style>
