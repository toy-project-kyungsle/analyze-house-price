<!-- 보고서 페이지: /report?apt=<단지키>. 단지 데이터를 받은 뒤 보고서를 그린다. -->
<script setup lang="ts">
import type { Complex } from '#shared/types';

const route = useRoute();
const data = useAptData();
const aptKey = computed(() => (typeof route.query.apt === 'string' ? route.query.apt : ''));

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; complex: Complex; updatedAt: string };
const state = ref<State>({ status: 'loading' });

watch(
  aptKey,
  async (key) => {
    state.value = { status: 'loading' };
    if (!key) return void (state.value = { status: 'error' });
    try {
      const [complex, index] = await Promise.all([data.complex(key), data.index()]);
      if (key === aptKey.value) state.value = { status: 'ready', complex, updatedAt: index.updatedAt };
    } catch {
      if (key === aptKey.value) state.value = { status: 'error' };
    }
  },
  { immediate: true },
);

useHead(() => ({
  title: state.value.status === 'ready' ? `${state.value.complex.name} · 아파트 수익률 보고서` : '아파트 수익률 보고서',
}));
</script>

<template>
  <div v-if="state.status === 'loading'" class="state" aria-busy="true">불러오는 중…</div>
  <div v-else-if="state.status === 'error'" class="state">
    <p class="state-title">단지 정보를 불러오지 못했어요</p>
    <p class="muted">주소가 바뀌었거나 잠시 연결이 끊겼을 수 있어요.</p>
    <NuxtLink class="btn" to="/">처음으로</NuxtLink>
  </div>
  <!-- 단지가 바뀌면 보고서 상태(입력·저장)를 새로 만들도록 key를 준다 -->
  <ReportDocument v-else :key="state.complex.key" :complex="state.complex" :updated-at="state.updatedAt" />
</template>

<style scoped>
.state {
  display: grid;
  justify-items: center;
  gap: 8px;
  padding: 80px 0;
  color: var(--text-2);
  text-align: center;
}

.state-title {
  color: var(--text);
  font-size: 18px;
  font-weight: 700;
}

.btn {
  margin-top: 8px;
}
</style>
