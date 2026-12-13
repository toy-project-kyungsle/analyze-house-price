<!-- O/X 선택. 고른 것을 다시 누르면 비운다. -->
<script setup lang="ts">
import type { Ox } from '#shared/report/draft';

const model = defineModel<Ox>({ required: true });
defineProps<{ label: string }>();

const OPTIONS = ['O', 'X'] as const;
</script>

<template>
  <span class="ox" role="radiogroup" :aria-label="label">
    <button
      v-for="o in OPTIONS"
      :key="o"
      type="button"
      role="radio"
      :aria-checked="model === o"
      class="opt"
      :class="[`opt--${o}`, { 'is-on': model === o }]"
      @click="model = model === o ? null : o"
    >
      {{ o }}
    </button>
  </span>
</template>

<style scoped>
.ox {
  display: inline-flex;
  gap: 6px;
}

.opt {
  width: 40px;
  height: 36px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-sm);
  background: var(--paper);
  font-size: 16px;
  font-weight: 800;
  color: var(--text-3);
  cursor: pointer;
}

.opt--O.is-on {
  border-color: var(--down);
  background: var(--down);
  color: #fff;
}

.opt--X.is-on {
  border-color: var(--up);
  background: var(--up);
  color: #fff;
}

@media print {
  .opt:not(.is-on) {
    display: none;
  }
}
</style>
