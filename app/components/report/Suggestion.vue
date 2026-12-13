<!--
  카카오맵으로 찾은 값을 칸에 넣자고 제안한다. 지금 칸과 같으면 보이지 않는다.
  자동으로 덮어쓰지 않는 이유: 검색 결과가 틀릴 수 있어서 사람이 보고 넣게 한다.
-->
<script setup lang="ts">
defineProps<{ show: boolean }>();
defineEmits<{ apply: [] }>();
</script>

<template>
  <div v-if="show" class="suggestion no-print">
    <p><span class="tag">카카오맵</span> <slot /></p>
    <button type="button" class="btn btn--sm" @click="$emit('apply')">이대로 넣기</button>
  </div>
</template>

<style scoped>
.suggestion {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 10px 12px;
  border: 1px solid var(--auto);
  border-radius: var(--radius-sm);
  background: var(--auto-soft);
  font-size: 13px;
}

.tag {
  margin-right: 4px;
  color: var(--auto);
  font-weight: 800;
}
</style>
