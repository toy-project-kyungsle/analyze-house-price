<!-- 보고서 위의 도구: 제출용 글 복사, 인쇄, 처음부터 다시 쓰기. -->
<script setup lang="ts">
import { reportText } from '#shared/report/export';

defineProps<{ updatedAt: string }>();
const emit = defineEmits<{ reset: [] }>();

const { filled, view } = useReport();
const toast = useToast();
const confirming = ref(false);

async function copyText() {
  try {
    await navigator.clipboard.writeText(reportText(view.value, filled.value));
    toast.show('보고서를 마크다운으로 복사했어요. 노션이나 과제 게시판에 붙여 넣으세요');
  } catch {
    toast.show('복사하지 못했어요. 브라우저 권한을 확인해 주세요');
  }
}

const print = () => window.print();

function reset() {
  if (!confirming.value) {
    confirming.value = true;
    setTimeout(() => (confirming.value = false), 4000);
    return;
  }
  confirming.value = false;
  emit('reset');
  toast.show('쓴 내용을 지웠어요');
}
</script>

<template>
  <div class="toolbar no-print">
    <p class="muted">실거래가 {{ updatedAt }} 기준 · 쓴 내용은 이 브라우저에 자동 저장돼요</p>
    <div class="actions">
      <button type="button" class="btn btn--sm btn--ghost" :class="{ danger: confirming }" @click="reset">
        {{ confirming ? '한 번 더 누르면 지워요' : '처음부터' }}
      </button>
      <button type="button" class="btn btn--sm" @click="print">인쇄·PDF</button>
      <button type="button" class="btn btn--sm btn--primary" @click="copyText">제출용 글 복사</button>
    </div>
  </div>
</template>

<style scoped>
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 13px;
}

.actions {
  display: flex;
  gap: 6px;
}

.danger {
  color: var(--up);
}
</style>
