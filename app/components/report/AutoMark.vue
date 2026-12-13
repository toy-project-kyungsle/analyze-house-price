<!-- 데이터에서 자동으로 채운 값 옆에 붙이는 표시 -->
<script setup lang="ts">
withDefaults(defineProps<{ source?: string }>(), { source: '국토교통부 실거래가' });
</script>

<template>
  <span class="auto no-print" :title="`${source}에서 자동으로 채웠어요. 고쳐 쓰면 그 값을 써요`">자동</span>
</template>

<style scoped>
.auto {
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--auto-soft);
  color: var(--auto);
  font-size: 11px;
  font-weight: 700;
}
</style>
