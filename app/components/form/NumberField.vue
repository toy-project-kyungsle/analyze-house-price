<!-- 숫자 입력. 쓰는 동안은 쓴 그대로 두고, 칸을 벗어나면 1,234처럼 보여 준다. 비우면 null. -->
<script setup lang="ts">
const model = defineModel<number | null>({ required: true });
const props = withDefaults(
  defineProps<{
    label: string;
    unit?: string;
    placeholder?: string;
    /** 소수 허용(학업성취도 63.8% 등) */
    decimal?: boolean;
  }>(),
  { unit: '', placeholder: '', decimal: false },
);

const typing = ref<string | null>(null);
const shown = computed(() => typing.value ?? (model.value === null ? '' : model.value.toLocaleString('ko-KR')));

function onInput(e: Event) {
  const raw = (e.target as HTMLInputElement).value;
  typing.value = raw;
  const cleaned = raw.replace(/[,\s]/g, '');
  if (cleaned === '') model.value = null;
  else {
    const n = props.decimal ? Number.parseFloat(cleaned) : Number.parseInt(cleaned, 10);
    if (Number.isFinite(n) && n >= 0) model.value = n;
  }
}
</script>

<template>
  <span class="number-field">
    <input
      class="input num"
      :aria-label="label"
      :placeholder="placeholder"
      :inputmode="decimal ? 'decimal' : 'numeric'"
      autocomplete="off"
      :value="shown"
      @input="onInput"
      @blur="typing = null"
    />
    <span v-if="unit" class="unit">{{ unit }}</span>
  </span>
</template>

<style scoped>
.number-field {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 100%;
}

.input {
  text-align: right;
  padding-right: calc(12px + var(--unit-space, 0px));
}

.number-field:has(.unit) .input {
  --unit-space: 28px;
}

.unit {
  position: absolute;
  right: 12px;
  color: var(--text-3);
  font-size: 13px;
  pointer-events: none;
}
</style>
