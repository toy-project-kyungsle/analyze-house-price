<!--
  1) 수익률 계산. 전고점·전저점에 샀다면 지금 얼마를 벌었는지.
    투자     전세를 끼고 샀다면 · 투자금 = 매수가 − 전세가
    내집마련  대출받아 들어가 살았다면 · 자기자본 = 매수가 − min(KB시세 × LTV, 한도)
  매수가·전세가·현재가는 위의 시세 표와 같은 값이다. 여기서는 KB시세와 대출 조건만 고친다.
  가이드대로 이 카드를 이미지로 저장해 과제에 붙인다.
-->
<script setup lang="ts">
import { eok, pct, ratio, signed } from '#shared/format';
import { DEFAULT_LOAN_LIMIT, DEFAULT_LTV } from '#shared/market';
import { ymLabel } from '#shared/month';

type Tab = 'invest' | 'home';
const TABS: { key: Tab; label: string; desc: string }[] = [
  { key: 'invest', label: '투자', desc: '전세를 끼고 샀다면 · 투자금 = 매수가 − 전세가' },
  { key: 'home', label: '내집마련', desc: '대출받아 들어가 살았다면 · 자기자본 = 매수가 − 대출' },
];
const NAMES = { peak: '전고점', trough: '전저점' } as const;

const { draft, view, setPrice } = useReport();
const toast = useToast();
const tab = ref<Tab>('invest');
const card = ref<HTMLElement>();
const saving = ref(false);

const loan = computed(() => draft.value.returns.loan);
const loanIsDefault = computed(() => loan.value.ltv === DEFAULT_LTV && loan.value.limit === DEFAULT_LOAN_LIMIT);
const ltvPercent = computed({
  get: () => Math.round(loan.value.ltv * 100),
  set: (v: number | null) => (loan.value.ltv = Math.min(v ?? 0, 100) / 100),
});
const loanLimit = computed({
  get: () => loan.value.limit,
  set: (v: number | undefined) => (loan.value.limit = v ?? DEFAULT_LOAN_LIMIT),
});

const columns = computed(() =>
  view.value.returns.map((r) => ({ ...r, point: view.value.points[r.buyAt]!, name: NAMES[r.buyAt as 'peak' | 'trough'] })),
);
const current = computed(() => view.value.points.current);
const tone = (n: number) => (n > 0 ? 'up' : n < 0 ? 'down' : '');

async function saveImage() {
  if (!card.value) return;
  saving.value = true;
  try {
    const { default: html2canvas } = await import('html2canvas');
    const paper = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim();
    const canvas = await html2canvas(card.value, {
      scale: 2,
      backgroundColor: paper,
      onclone(doc) {
        // html2canvas는 input 안 글자를 어긋나게 그려서 글자로 바꿔 둔다
        doc.querySelectorAll('[data-capture] input').forEach((input) => {
          const span = doc.createElement('span');
          span.className = 'captured';
          span.textContent = (input as HTMLInputElement).value;
          input.replaceWith(span);
        });
        doc.querySelectorAll('[data-capture] .no-capture, [data-capture] .no-print').forEach((el) => el.remove());
      },
    });
    const a = document.createElement('a');
    const label = TABS.find((t) => t.key === tab.value)!.label;
    a.download = `${view.value.complex.name}_${view.value.areaLabel}_${label}_수익률.png`.replace(/\s+/g, '');
    a.href = canvas.toDataURL('image/png');
    a.click();
    toast.show('이미지를 저장했어요. 보고서 과제에 붙여 넣으세요');
  } catch {
    toast.show('이미지를 만들지 못했어요');
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <ReportItem title="수익률 계산" basis="5년 내 투자 타이밍">
    <section ref="card" class="card" data-capture>
      <header class="card-head">
        <div>
          <p class="card-title">그때 샀다면</p>
          <p class="muted card-sub">{{ view.complex.name }} · {{ view.areaLabel }} (전용 {{ view.type.area }}㎡)</p>
        </div>
        <div class="tabs no-capture" role="tablist" aria-label="계산 방식">
          <button
            v-for="t in TABS"
            :key="t.key"
            type="button"
            role="tab"
            class="tab"
            :aria-selected="tab === t.key"
            @click="tab = t.key"
          >
            {{ t.label }}
          </button>
        </div>
      </header>
      <p class="muted desc">{{ TABS.find((t) => t.key === tab)!.desc }}</p>

      <p v-if="!current" class="muted empty">매매 거래가 없어 수익률을 계산할 수 없어요.</p>
      <template v-else>
        <div class="verdicts">
          <div v-for="c in columns" :key="c.buyAt" class="verdict">
            <p class="when"><ReportMarker :kind="c.buyAt" />{{ c.name }} {{ ymLabel(c.point.ym) }}에 샀다면</p>
            <template v-if="tab === 'invest' && !c.invest">
              <p class="muted">이 시기 전세 거래가 없어요. 위 시세 표에 전세가를 넣어 주세요.</p>
            </template>
            <template v-else>
              <p class="rate num" :class="tone(c.home.profit)">{{ pct(tab === 'invest' ? c.invest!.rate : c.home.rate) }}</p>
              <p class="muted small">
                순수익 {{ signed(c.home.profit) }} ·
                {{ tab === 'invest' ? `투자금 ${eok(c.invest!.invest)}` : `자기자본 ${eok(c.home.equity)}` }}
              </p>
            </template>
          </div>
        </div>

        <div v-if="tab === 'home'" class="loan no-capture">
          <label class="loan-field">
            <span>LTV</span>
            <FormNumberField v-model="ltvPercent" label="LTV" unit="%" />
          </label>
          <label class="loan-field">
            <span>대출 한도</span>
            <FormAmountField v-model="loanLimit" label="대출 한도" :auto="DEFAULT_LOAN_LIMIT" />
          </label>
          <button v-if="!loanIsDefault" type="button" class="btn btn--sm btn--ghost" @click="draft.returns.loan = { ltv: DEFAULT_LTV, limit: DEFAULT_LOAN_LIMIT }">
            기본값(70% · 6억)
          </button>
        </div>

        <div class="table-wrap">
          <table class="rtable">
            <thead>
              <tr>
                <th scope="col"><span class="sr-only">항목</span></th>
                <th v-for="c in columns" :key="c.buyAt" scope="col">
                  <ReportMarker :kind="c.buyAt" /> {{ c.name }} 매수 <small>{{ ymLabel(c.point.ym) }}</small>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">매수가</th>
                <td v-for="c in columns" :key="c.buyAt" class="num">{{ eok(c.point.sale) }}</td>
              </tr>
              <template v-if="tab === 'invest'">
                <tr>
                  <th scope="row">전세가</th>
                  <td v-for="c in columns" :key="c.buyAt" class="num">
                    <template v-if="c.invest">
                      {{ eok(c.point.jeonse!) }} <small class="muted">전세가율 {{ ratio(c.invest.jeonseRatio) }}</small>
                    </template>
                    <span v-else class="muted">–</span>
                  </td>
                </tr>
                <tr>
                  <th scope="row">투자금 <small>매수가 − 전세가</small></th>
                  <td v-for="c in columns" :key="c.buyAt" class="num">{{ c.invest ? eok(c.invest.invest) : '–' }}</td>
                </tr>
              </template>
              <template v-else>
                <tr>
                  <th scope="row">KB시세 <small>KB부동산 일반평균가</small></th>
                  <td v-for="c in columns" :key="c.buyAt">
                    <FormAmountField
                      :model-value="draft.returns.prices[c.buyAt]?.kb"
                      :label="`${c.name} KB시세`"
                      :auto="c.point.sale"
                      @update:model-value="(v) => setPrice(c.buyAt, 'kb', v)"
                    />
                  </td>
                </tr>
                <tr>
                  <th scope="row">대출 <small>min(KB × {{ ltvPercent }}%, 한도)</small></th>
                  <td v-for="c in columns" :key="c.buyAt" class="num">{{ eok(c.home.loan) }}</td>
                </tr>
                <tr>
                  <th scope="row">자기자본 <small>매수가 − 대출</small></th>
                  <td v-for="c in columns" :key="c.buyAt" class="num">{{ eok(c.home.equity) }}</td>
                </tr>
              </template>
              <tr>
                <th scope="row">현재 매매가 <small>{{ ymLabel(current.ym) }}</small></th>
                <td v-for="c in columns" :key="c.buyAt" class="num">{{ eok(current.sale) }}</td>
              </tr>
              <tr>
                <th scope="row">순수익 <small>현재 − 매수가</small></th>
                <td v-for="c in columns" :key="c.buyAt" class="num" :class="tone(c.home.profit)">{{ signed(c.home.profit) }}</td>
              </tr>
              <tr class="strong">
                <th scope="row">수익률 <small>순수익 ÷ {{ tab === 'invest' ? '투자금' : '자기자본' }}</small></th>
                <td v-for="c in columns" :key="c.buyAt" class="num" :class="tone(c.home.profit)">
                  <template v-if="tab === 'home'">{{ pct(c.home.rate) }}</template>
                  <template v-else>{{ c.invest ? pct(c.invest.rate) : '–' }}</template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
      <p class="muted foot">아파트 수익률 보고서 · 국토교통부 실거래가 기준</p>
    </section>

    <div class="actions no-print">
      <span class="muted small">매수가·전세가·현재가는 위 시세 표에서 고쳐요</span>
      <button type="button" class="btn btn--sm" :disabled="saving || !current" @click="saveImage">
        {{ saving ? '만드는 중…' : '이미지로 저장' }}
      </button>
    </div>
  </ReportItem>
</template>

<style scoped>
.card {
  padding: 20px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--paper);
}

.card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.card-title {
  font-size: 17px;
  font-weight: 800;
}

.card-sub,
.desc,
.small,
.foot {
  font-size: 13px;
}

.desc {
  margin-top: 8px;
}

.tabs {
  display: inline-flex;
  padding: 3px;
  border-radius: 999px;
  background: var(--surface-2);
}

.tab {
  padding: 5px 14px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-2);
  cursor: pointer;
}

.tab[aria-selected='true'] {
  background: var(--paper);
  color: var(--text);
  box-shadow: 0 1px 3px rgba(16, 24, 40, 0.12);
}

.empty {
  padding: 24px 0;
}

.verdicts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 10px;
  margin-top: 16px;
}

.verdict {
  padding: 16px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}

.when {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
}

.rate {
  margin: 4px 0 2px;
  font-size: 30px;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.loan {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 12px;
  margin-top: 16px;
}

.loan-field {
  display: grid;
  gap: 4px;
  width: 160px;
  font-size: 13px;
  font-weight: 600;
}

.table-wrap {
  margin-top: 16px;
  overflow-x: auto;
}

.rtable {
  width: 100%;
  min-width: 460px;
  border-collapse: collapse;
  font-size: 14px;
}

.rtable th,
.rtable td {
  padding: 10px 8px;
  border-bottom: 1px solid var(--line);
  text-align: right;
  vertical-align: top;
}

.rtable th[scope='row'] {
  text-align: left;
  font-weight: 600;
}

.rtable thead th {
  color: var(--text-2);
  font-size: 13px;
}

.rtable small {
  display: block;
  color: var(--text-3);
  font-size: 11px;
  font-weight: 500;
}

.rtable td small {
  display: inline;
}

.strong td {
  font-size: 18px;
  font-weight: 800;
}

.foot {
  margin-top: 12px;
  text-align: right;
  font-size: 11px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.card :deep(.captured) {
  font-weight: 600;
}

/* 휴대폰: 표를 옆으로 밀지 않게 글자·여백을 줄여 세 칸을 화면 안에 넣는다 */
@media (max-width: 560px) {
  .card {
    padding: 14px;
  }

  .rate {
    font-size: 26px;
  }

  .rtable {
    min-width: 0;
    font-size: 14px;
  }

  .rtable th,
  .rtable td {
    padding: 8px 4px;
    overflow-wrap: anywhere;
  }

  .rtable th[scope='row'] {
    width: 30%;
  }

  .rtable td small {
    display: block;
  }

  .strong td {
    font-size: 16px;
  }
}
</style>
