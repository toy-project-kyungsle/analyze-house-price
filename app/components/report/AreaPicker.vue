<!-- 평형 고르기. 매매 건수가 많은 평형일수록 시세가 믿을 만해서 건수를 함께 보여 준다. -->
<script setup lang="ts">
import { areaInfo, complexRatio } from '#shared/area';
import { totalCount } from '#shared/market';
import type { AptType } from '#shared/types';

const props = defineProps<{ types: AptType[]; selected: AptType }>();
defineEmits<{ select: [type: AptType] }>();

const options = computed(() => {
  const ratio = complexRatio(props.types);
  return props.types.map((t) => ({ type: t, label: areaInfo(t.area, t.supply, ratio).label, count: totalCount(t.S) }));
});
</script>

<template>
  <div class="area-picker">
    <p class="title">평형 <span class="muted">보는 평수가 정해지지 않았다면 수요가 많은 30평형대를 고르세요</span></p>
    <div class="chips" role="radiogroup" aria-label="평형">
      <button
        v-for="o in options"
        :key="o.type.area"
        type="button"
        role="radio"
        class="chip"
        :class="{ 'is-on': o.type === selected }"
        :aria-checked="o.type === selected"
        @click="$emit('select', o.type)"
      >
        <strong>{{ o.label }}</strong>
        <span>전용 {{ o.type.area }}㎡ · 매매 {{ o.count }}건</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.title {
  margin-bottom: 8px;
  font-weight: 700;
}

.title .muted {
  margin-left: 6px;
  font-size: 13px;
  font-weight: 500;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip {
  display: grid;
  padding: 8px 14px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
  background: var(--paper);
  text-align: left;
  cursor: pointer;
}

.chip span {
  color: var(--text-3);
  font-size: 12px;
}

.chip.is-on {
  border-color: var(--ink);
  background: var(--ink);
  color: var(--ink-contrast);
}

.chip.is-on span {
  color: inherit;
  opacity: 0.7;
}

@media print {
  .chip:not(.is-on) {
    display: none;
  }
}
</style>
