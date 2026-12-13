<!-- 보고서 제목과 1) 단지 정보. 연식·위치는 실거래가에서, 세대수는 직접 넣는다. -->
<script setup lang="ts">
const { draft, view } = useReport();
const complex = computed(() => view.value.complex);
const address = computed(() => {
  const c = complex.value;
  return [c.sido, c.sigungu, c.dong, c.jibun].filter(Boolean).join(' ');
});
const mapUrl = computed(() => `https://map.kakao.com/?q=${encodeURIComponent(`${complex.value.dong} ${complex.value.name}`)}`);
</script>

<template>
  <header class="cover">
    <p class="eyebrow">아파트 수익률 보고서</p>
    <h1>{{ view.title }}</h1>
    <p v-if="complex.aliases" class="muted aliases">
      실거래가에 {{ complex.aliases.join(' · ') }}로 나뉘어 있던 것을 합쳤어요
    </p>

    <dl class="facts">
      <div>
        <dt>단지명</dt>
        <dd>{{ complex.dong }} {{ complex.name }}</dd>
      </div>
      <div>
        <dt>연식</dt>
        <dd>{{ complex.year ? `${complex.year}년식` : '알 수 없음' }}<ReportAutoMark v-if="complex.year" /></dd>
      </div>
      <div>
        <dt>세대수</dt>
        <dd class="field">
          <FormNumberField v-model="draft.complex.households" label="세대수" unit="세대" placeholder="예) 319" />
        </dd>
      </div>
      <div>
        <dt>위치</dt>
        <dd>
          {{ address }}
          <a class="link no-print" :href="mapUrl" target="_blank" rel="noopener">카카오맵에서 보기 ↗</a>
        </dd>
      </div>
    </dl>
    <p class="hint no-print muted">
      세대수는 네이버 부동산이나 호갱노노 단지 정보에서 확인할 수 있어요. 위치 지도는 화면 캡처(윈도우 Win+Shift+S, 맥 Shift+Cmd+4)로 붙여 넣으세요.
    </p>
  </header>
</template>

<style scoped>
.cover {
  padding: 32px 28px;
  border-radius: var(--radius);
  background: var(--paper);
  box-shadow: var(--shadow);
}

.eyebrow {
  color: var(--text-3);
  font-size: 13px;
  font-weight: 700;
}

h1 {
  margin-top: 4px;
  font-size: clamp(22px, 4vw, 30px);
  line-height: 1.35;
  letter-spacing: -0.02em;
}

.aliases {
  margin-top: 6px;
  font-size: 13px;
}

.facts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 16px 24px;
  margin: 24px 0 0;
}

dt {
  color: var(--text-3);
  font-size: 13px;
  font-weight: 600;
}

dd {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  margin: 2px 0 0;
  font-weight: 700;
}

.field {
  max-width: 180px;
}

.hint {
  margin-top: 16px;
  font-size: 13px;
}

@media (max-width: 640px) {
  .cover {
    padding: 24px 16px;
  }
}

@media print {
  .cover {
    padding: 0;
    box-shadow: none;
  }
}
</style>
