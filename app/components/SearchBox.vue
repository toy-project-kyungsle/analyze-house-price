<!-- 단지 검색. 이름·동·지번·초성으로 찾고, 고르면 그 단지의 보고서를 연다. 키보드(↑↓ Enter Esc)로도 고를 수 있다. -->
<script setup lang="ts">
import type { ComplexSummary } from '#shared/types';

withDefaults(defineProps<{ compact?: boolean; autofocus?: boolean }>(), { compact: false, autofocus: false });

const { search } = useAptData();
const query = ref('');
const results = ref<ComplexSummary[]>([]);
const total = ref(0);
const active = ref(0);
const open = ref(false);
const listId = useId();

let seq = 0;
watch(query, async (q) => {
  const mine = ++seq;
  const res = await search(q);
  if (mine !== seq) return; // 늦게 온 이전 검색 결과는 버린다
  results.value = res.items;
  total.value = res.total;
  active.value = 0;
  open.value = true;
});

function choose(c: ComplexSummary | undefined) {
  if (!c) return;
  open.value = false;
  query.value = '';
  navigateTo({ path: '/report', query: { apt: c.key } });
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') active.value = Math.min(active.value + 1, results.value.length - 1);
  else if (e.key === 'ArrowUp') active.value = Math.max(active.value - 1, 0);
  else if (e.key === 'Enter') choose(results.value[active.value]);
  else if (e.key === 'Escape') open.value = false;
  else return;
  e.preventDefault();
}

</script>

<template>
  <div class="search" :class="{ 'is-compact': compact }">
    <input
      v-model="query"
      class="input field"
      type="search"
      role="combobox"
      :aria-expanded="open && results.length > 0"
      :aria-controls="listId"
      aria-label="단지 검색"
      placeholder="단지 이름, 동, 지번 (예: 래미안위브, 답십리동)"
      autocomplete="off"
      :autofocus="autofocus"
      @keydown="onKey"
      @focus="open = true"
      @blur="open = false"
    />
    <ul v-if="open && query.trim().length >= 2" :id="listId" class="results" role="listbox">
      <li
        v-for="(c, i) in results"
        :key="c.key"
        role="option"
        :aria-selected="i === active"
        class="result"
        :class="{ 'is-active': i === active }"
        @mousedown.prevent="choose(c)"
        @mousemove="active = i"
      >
        <span class="name">{{ c.name }}</span>
        <span class="meta">
          {{ c.sigungu }} {{ c.dong }}<template v-if="c.jibun"> {{ c.jibun }}</template>
          <template v-if="c.year"> · {{ c.year }}년</template>
          <template v-if="c.households"> · {{ c.households.toLocaleString() }}세대</template> · 평형 {{ c.areas.length }}개
        </span>
      </li>
      <li v-if="!results.length" class="empty">찾는 단지가 없어요</li>
      <li v-else-if="total > results.length" class="empty">{{ total.toLocaleString() }}곳 중 {{ results.length }}곳만 보여요. 더 좁혀 보세요</li>
    </ul>
  </div>
</template>

<style scoped>
.search {
  position: relative;
}

.field {
  height: 52px;
  padding: 0 18px;
  border-radius: 999px;
  font-size: 16px;
}

.is-compact .field {
  height: 40px;
  font-size: 14px;
}

.results {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  z-index: 30;
  max-height: 420px;
  margin: 0;
  padding: 6px;
  overflow-y: auto;
  list-style: none;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--paper);
  box-shadow: 0 16px 40px rgba(16, 24, 40, 0.14);
}

.result {
  display: grid;
  gap: 1px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  cursor: pointer;
}

.result.is-active {
  background: var(--surface-2);
}

.name {
  font-weight: 700;
}

.meta,
.empty {
  color: var(--text-3);
  font-size: 13px;
}

.empty {
  padding: 10px 12px;
}
</style>
