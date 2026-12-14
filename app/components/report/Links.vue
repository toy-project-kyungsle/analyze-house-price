<!-- 칸을 직접 채우거나 자동 값을 확인할 때 가 볼 사이트. 인쇄에는 나오지 않는다. -->
<script setup lang="ts">
defineProps<{ links: { label: string; href: string }[] }>();
</script>

<template>
  <nav class="links no-print" aria-label="참고 사이트">
    <span class="title">참고</span>
    <a v-for="l in links" :key="l.href" class="pill" :href="l.href" target="_blank" rel="noopener">{{ l.label }} ↗</a>
  </nav>
</template>

<style scoped>
.links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
  font-size: 13px;
}

.title {
  margin-right: 2px;
  color: var(--text-3);
  font-weight: 700;
}

.pill {
  padding: 3px 10px;
  border: 1px solid var(--line-strong);
  border-radius: 999px;
  color: inherit;
  text-decoration: none;
}

.pill:hover {
  border-color: currentColor;
}
</style>
