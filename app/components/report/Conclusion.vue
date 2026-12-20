<!--
  PART3 투자 결론(3주차). 다섯 가지 항목마다 O/X와 이유 한 줄을 적고, 마지막에 매수 여부를 적는다.
  판단은 사용자가 하고, 앞에서 채운 값 중 판단에 쓸 만한 것(세대수, 수익률, 전세가율, 입주물량)을 옆에 짚어 준다.
-->
<script setup lang="ts">
import { pct, ratio } from '#shared/format';
import { CHECKS, suggestLiquidity } from '#shared/report/checks';
import { ratioLabel } from '#shared/report/supply';
import type { CheckKey } from '#shared/report/draft';

const { draft, filled, view } = useReport();

/** 항목마다 앞에서 채운 값으로 판단 근거를 한 줄 보여 준다 */
const evidence = computed<Partial<Record<CheckKey, string>>>(() => {
  const out: Partial<Record<CheckKey, string>> = {};
  const households = filled.value.complex.households;
  const suggested = suggestLiquidity(households);
  if (suggested) out.liquidity = `${households!.toLocaleString()}세대 → 세대수 기준 ${suggested}`;

  const rates = view.value.returns
    .filter((r) => r.invest)
    .map((r) => `${r.buyAt === 'peak' ? '전고점' : '전저점'} 매수 ${pct(r.invest!.rate)}`);
  if (rates.length) out.returns = `과거 투자 수익률: ${rates.join(' · ')}`;

  const now = view.value.points.current;
  if (now?.jeonse) out.principal = `현재 전세가율 ${ratio(now.jeonse / now.sale)}`;

  const s = view.value.supply;
  if (s.ratio !== null) {
    const span = `${s.years[0]}~${s.years[s.years.length - 1]}년`;
    out.risk = `${span} 연평균 입주량이 연 적정수요의 ${ratioLabel(s.ratio)} (공급 ${view.value.grades.supply}등급)`;
  }
  return out;
});
</script>

<template>
  <ReportPart :part="3" :week="3" title="투자 결론">
    <ol class="checks">
      <li v-for="c in CHECKS" :key="c.key" class="check">
        <div class="text">
          <p class="title">{{ c.title }} <span class="muted">({{ c.question }})</span></p>
          <p class="guide muted no-print">{{ c.guide }}</p>
          <p v-if="evidence[c.key]" class="evidence">{{ evidence[c.key] }}</p>
          <input
            v-model="draft.conclusion.notes[c.key]"
            class="input note"
            :aria-label="`${c.title} 평가 이유`"
            placeholder="이렇게 판단한 이유 한 줄"
          />
        </div>
        <FormOxToggle v-model="draft.conclusion.checks[c.key]" :label="c.title" />
      </li>
    </ol>

    <FormNote
      v-model="draft.conclusion.decision"
      label="나의 투자 결론(매수 여부)"
      placeholder="예) 주요 업무지구까지 1시간 안쪽으로 입지가 좋고 수요가 충분해 환금성도 문제없어 보여 투자 가능하다고 판단한다."
    />
  </ReportPart>
</template>

<style scoped>
.checks {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
}

.check {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 0;
  border-bottom: 1px solid var(--line);
}

.check:first-child {
  padding-top: 0;
}

.text {
  flex: 1;
  min-width: 0;
}

.note {
  margin-top: 8px;
}

.title {
  font-weight: 700;
}

.title .muted {
  font-weight: 500;
}

.guide,
.evidence {
  font-size: 13px;
}

.evidence {
  display: inline-block;
  margin-top: 6px;
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--auto-soft);
  color: var(--auto);
  font-weight: 600;
}

/* 휴대폰: O/X는 제목 옆에 두고, 설명·근거·이유 칸은 아래로 내려 화면 폭을 다 쓴다 */
@media (max-width: 560px) {
  .check {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 12px;
  }

  .text {
    display: contents;
  }

  .text > * {
    grid-column: 1 / -1;
  }

  .text > .title {
    grid-column: 1;
    grid-row: 1;
    align-self: center;
  }

  .check > .ox {
    grid-column: 2;
    grid-row: 1;
  }

  .evidence {
    justify-self: start;
  }
}
</style>
