<!-- 차트와 같은 모양의 시점 표시: 전고점 ▲ · 전저점 ▼ · 현재 ◆ -->
<script setup lang="ts">
import type { PointKind } from '#shared/market';

defineProps<{ kind: PointKind }>();
</script>

<template>
  <svg class="marker" :class="`marker--${kind}`" viewBox="0 0 12 12" aria-hidden="true">
    <path v-if="kind === 'peak'" d="M6 1.5 11 10.5H1z" />
    <path v-else-if="kind === 'trough'" d="M6 10.5 1 1.5h10z" />
    <path v-else d="M6 1 11 6 6 11 1 6z" />
  </svg>
</template>

<style scoped>
.marker {
  flex: none;
  width: 11px;
  height: 11px;
}

.marker--peak {
  fill: var(--peak);
}

.marker--trough {
  fill: var(--trough);
}

.marker--current {
  fill: var(--current);
}
</style>
