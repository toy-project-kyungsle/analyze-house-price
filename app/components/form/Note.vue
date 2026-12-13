<!-- 서술형 답. 글이 길어지면 칸도 늘어난다. -->
<script setup lang="ts">
const model = defineModel<string>({ required: true });
defineProps<{ label: string; placeholder?: string }>();

const el = ref<HTMLTextAreaElement>();

function fit() {
  const t = el.value;
  if (!t) return;
  t.style.height = 'auto';
  t.style.height = `${t.scrollHeight + 2}px`;
}

watch(model, () => nextTick(fit));
onMounted(fit);
</script>

<template>
  <label class="note">
    <span class="label">{{ label }}</span>
    <textarea ref="el" v-model="model" class="input" rows="3" :placeholder="placeholder" />
  </label>
</template>

<style scoped>
.note {
  display: grid;
  gap: 6px;
}

.label {
  font-weight: 700;
}

.input {
  height: auto;
  min-height: 88px;
  padding: 10px 12px;
  line-height: 1.65;
  resize: none;
  overflow: hidden;
}

@media print {
  .input {
    min-height: 0;
  }
}
</style>
