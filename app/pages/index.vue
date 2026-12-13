<!-- 첫 화면: 단지를 검색하거나, 쓰던 보고서를 이어 쓴다. -->
<script setup lang="ts">
const recent = ref<RecentReport[]>([]);
onMounted(() => (recent.value = recentReports()));

const STEPS = [
  { week: '1주차', title: '입지분석', desc: '직장·교통·학군·환경 등급과 가치판단' },
  { week: '2주차', title: '수익률 분석', desc: '전고점·전저점·현재 시세로 수익률 자동 계산' },
  { week: '3주차', title: '투자 결론', desc: '다섯 가지 항목 O/X와 매수 여부' },
];

const ago = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
</script>

<template>
  <section class="hero">
    <h1>단지 하나만 고르면<br />수익률 보고서 틀이 완성돼요</h1>
    <p class="lead">실거래가로 시세와 수익률을 채워 두고, 가이드 순서대로 나머지 칸을 안내해요.</p>
    <SearchBox class="hero-search" autofocus />
  </section>

  <section v-if="recent.length" class="block">
    <h2>쓰던 보고서</h2>
    <ul class="recent">
      <li v-for="r in recent" :key="r.key">
        <NuxtLink :to="{ path: '/report', query: { apt: r.key } }" class="recent-item">
          <span class="recent-name">{{ r.name }}</span>
          <span class="muted">{{ ago(r.editedAt) }} 수정</span>
        </NuxtLink>
      </li>
    </ul>
  </section>

  <section class="block">
    <h2>보고서는 이렇게 채워져요</h2>
    <ol class="steps">
      <li v-for="s in STEPS" :key="s.week" class="step">
        <span class="week">{{ s.week }}</span>
        <strong>{{ s.title }}</strong>
        <span class="muted">{{ s.desc }}</span>
      </li>
    </ol>
    <p class="note muted">쓴 내용은 이 브라우저에 저장돼요. 다음 주에 같은 단지를 열면 이어서 쓸 수 있어요.</p>
  </section>
</template>

<style scoped>
.hero {
  padding: 56px 0 40px;
  text-align: center;
}

h1 {
  font-size: clamp(26px, 5vw, 38px);
  line-height: 1.3;
  letter-spacing: -0.02em;
}

.lead {
  margin-top: 14px;
  color: var(--text-2);
}

.hero-search {
  max-width: 560px;
  margin: 28px auto 0;
  text-align: left;
}

.block {
  margin-top: 36px;
}

h2 {
  margin-bottom: 12px;
  font-size: 17px;
}

.recent {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.recent-item {
  display: grid;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--paper);
  text-decoration: none;
  font-size: 13px;
}

.recent-item:hover {
  border-color: var(--line-strong);
}

.recent-name {
  font-size: 15px;
  font-weight: 700;
}

.steps {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.step {
  display: grid;
  gap: 2px;
  padding: 18px;
  border-radius: var(--radius);
  background: var(--paper);
  box-shadow: var(--shadow);
  font-size: 13px;
}

.step strong {
  font-size: 16px;
}

.week {
  color: var(--text-3);
  font-weight: 700;
}

.note {
  margin-top: 12px;
  font-size: 13px;
}
</style>
