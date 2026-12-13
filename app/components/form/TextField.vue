<!--
  한 줄 글 입력. auto가 있으면 빈 칸 대신 그 값을 '자동'으로 보여 준다.
  자동 값을 고쳐 쓰면 그 글이 되고, 다 지우고 칸을 벗어나면 다시 자동 값으로 돌아간다.
-->
<script setup lang="ts">
const model = defineModel<string>({ required: true });
const props = withDefaults(defineProps<{ label: string; placeholder?: string; auto?: string; autoSource?: string }>(), {
  placeholder: '',
  auto: undefined,
  autoSource: undefined,
});

const typing = ref<string | null>(null);
const isAuto = computed(() => !model.value.trim() && props.auto !== undefined);
const shown = computed(() => typing.value ?? (isAuto.value ? props.auto : model.value));

function onInput(e: Event) {
  typing.value = (e.target as HTMLInputElement).value;
  model.value = typing.value;
}
</script>

<template>
  <span class="text-field">
    <input
      class="input"
      :class="{ 'input--auto': isAuto }"
      :aria-label="label"
      :placeholder="placeholder"
      :value="shown"
      @focus="typing = shown ?? ''"
      @input="onInput"
      @blur="typing = null"
    />
    <ReportAutoMark v-if="isAuto && typing === null" class="mark" :source="autoSource" />
  </span>
</template>

<style scoped>
.text-field {
  position: relative;
  display: flex;
  align-items: center;
}

.input--auto {
  padding-right: 52px;
}

.mark {
  position: absolute;
  right: 10px;
}
</style>
