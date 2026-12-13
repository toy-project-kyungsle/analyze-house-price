<!-- S·A·B·C 등급. 색은 가이드 표를 따른다. -->
<script setup lang="ts">
import type { Grade } from '#shared/report/grades';

defineProps<{ grade: Grade | null }>();
</script>

<template>
  <span v-if="grade" class="badge" :class="`badge--${grade.toLowerCase()}`">{{ grade }}등급</span>
  <span v-else class="badge badge--empty">입력하면 등급이 나와요</span>
</template>

<style scoped>
.badge {
  flex: none;
  padding: 3px 12px;
  border-radius: 999px;
  color: #fff;
  font-size: 13px;
  font-weight: 800;
}

.badge--s {
  background: var(--grade-s);
}

.badge--a {
  background: var(--grade-a);
}

.badge--b {
  background: var(--grade-b);
}

.badge--c {
  background: var(--grade-c);
}

.badge--empty {
  background: var(--surface-2);
  color: var(--text-3);
  font-weight: 600;
}
</style>
