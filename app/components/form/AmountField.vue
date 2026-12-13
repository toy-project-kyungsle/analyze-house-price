<!--
  금액 입력(만원). '8억 4500'·'84,500'·'8.45억'을 모두 받는다.
  auto(실거래 평균)와 다르면 고친 값으로 표시하고, 되돌리기 버튼을 보여 준다.
-->
<script setup lang="ts">
import { eok, manwon, parseAmount } from '#shared/format';

/** 고친 값. undefined면 auto를 쓴다 */
const model = defineModel<number | undefined>();
const props = defineProps<{
  label: string;
  /** 실거래가로 정한 값. 고치지 않으면 이 값을 쓴다 */
  auto: number | null;
}>();

const typing = ref<string | null>(null);
const value = computed(() => model.value ?? props.auto);
const edited = computed(() => model.value !== undefined && model.value !== props.auto);
const shown = computed(() => typing.value ?? (value.value === null ? '' : manwon(value.value)));

function onInput(e: Event) {
  const raw = (e.target as HTMLInputElement).value;
  typing.value = raw;
  const n = parseAmount(raw);
  if (n === null || n < 0) return;
  model.value = n === props.auto ? undefined : n;
}

function onFocus(e: FocusEvent) {
  const el = e.target as HTMLInputElement;
  requestAnimationFrame(() => el.select());
}
</script>

<template>
  <span class="amount" :class="{ 'is-edited': edited }">
    <span class="box">
      <input
        class="input num"
        :aria-label="`${label} (만원)`"
        inputmode="decimal"
        autocomplete="off"
        :placeholder="auto === null ? '거래 없음' : ''"
        :value="shown"
        @input="onInput"
        @focus="onFocus"
        @blur="typing = null"
        @keydown.enter="($event.target as HTMLInputElement).blur()"
      />
      <span class="unit">만</span>
    </span>
    <span class="sub">
      <template v-if="value !== null">{{ eok(value) }}</template>
      <button v-if="edited" type="button" class="reset no-print" @click="model = undefined">
        실거래 {{ auto === null ? '없음' : eok(auto) }}로 되돌리기
      </button>
    </span>
  </span>
</template>

<style scoped>
.amount {
  display: inline-flex;
  flex-direction: column;
  gap: 2px;
  width: 100%;
}

.box {
  position: relative;
  display: flex;
  align-items: center;
}

.input {
  padding-right: 34px;
  text-align: right;
  font-weight: 600;
}

.unit {
  position: absolute;
  right: 12px;
  color: var(--text-3);
  font-size: 13px;
  pointer-events: none;
}

.is-edited .input {
  border-color: var(--edited);
  background: var(--edited-soft);
}

.sub {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 2px 8px;
  color: var(--text-3);
  font-size: 12px;
}

.reset {
  padding: 0;
  border: 0;
  background: none;
  color: var(--edited);
  font-size: 12px;
  text-decoration: underline;
  cursor: pointer;
}
</style>
