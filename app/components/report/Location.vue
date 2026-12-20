<!-- PART1 입지분석(1주차). 구 단위로 직장·교통·학군·환경·공급을 적으면 가이드 기준으로 등급을 매긴다. -->
<script setup lang="ts">
import { CRITERIA } from '#shared/report/criteria';
import { DESTINATIONS, distanceLabel, transitRouteUrl, type NearbyPlace } from '#shared/report/nearby';
import { DEMAND_RATE, defaultSupplyStart, ratioLabel, SUPPLY_YEARS } from '#shared/report/supply';

const { draft, defaults, view, nearby, nowYm } = useReport();
const loc = computed(() => draft.value.location);
const complex = computed(() => view.value.complex);
const grades = computed(() => view.value.grades);

const PLACEHOLDER = { gangnam: '예) 49', yeouido: '예) 45', cityHall: '예) 32' } as const;

/** 카카오맵이 찾은 곳과 거리. 자동으로 채운 값이 무엇을 보고 채웠는지 알려 준다 */
const found = computed(() => (nearby.value.status === 'ready' ? nearby.value.found : null));
const withDistance = (list: NearbyPlace[]) =>
  list.length ? list.map((p) => `${p.name} ${distanceLabel(p.distance)}`).join(', ') : '없음';
const KAKAO = '카카오맵 검색';
const TRANSIT_SOURCE = '카카오 대중교통 길찾기';

/** 카카오맵이 단지 위치를 찾았으면 출발지(단지)·도착지(역)가 채워진 대중교통 길찾기로 연다 */
const home = computed(() =>
  nearby.value.status === 'ready' ? { name: complex.value.name, ...nearby.value.center } : null,
);
const kakaoRoute = (to: (typeof DESTINATIONS)[number]) => transitRouteUrl(to, home.value);
const kakaoSearch = (q: string) => `https://map.kakao.com/?q=${encodeURIComponent(q)}`;

/** 항목마다 직접 확인하러 갈 사이트 */
const links = computed(() => {
  const c = complex.value;
  return {
    job: [
      { label: 'KOSIS 시군구 종사자수', href: `https://kosis.kr/search/search.do?query=${encodeURIComponent('시군구 산업별 사업체수 종사자수')}` },
      ...(c.sido === '서울'
        ? [{ label: '서울 열린데이터 사업체현황', href: 'https://data.seoul.go.kr/dataList/DT201004C010009/S/2/datasetView.do' }]
        : []),
    ],
    transit: DESTINATIONS.map((d) => ({ label: `카카오맵 ${d.name} 길찾기`, href: kakaoRoute(d) })),
    school: [
      { label: '아실 학군', href: 'https://asil.kr/asil/' },
      { label: '학교알리미', href: 'https://www.schoolinfo.go.kr/' },
      { label: `카카오맵 ${c.dong} 중학교`, href: kakaoSearch(`${c.sigungu} ${c.dong} 중학교`) },
    ],
    environment: [
      { label: `카카오맵 ${c.sigungu} 백화점`, href: kakaoSearch(`${c.sigungu} 백화점`) },
      { label: `카카오맵 ${c.dong} 대형마트`, href: kakaoSearch(`${c.sigungu} ${c.dong} 대형마트`) },
      { label: '카카오맵에서 단지 보기', href: kakaoSearch(`${c.sigungu} ${c.dong} ${c.name}`) },
    ],
  };
});

/** 부동산지인 화면. 지역 코드를 알면 그 지역으로 바로 연다 */
const aptgin = computed(() => {
  const loc = complex.value.supplyStats ? `/loc/${complex.value.supplyStats.code}00000` : '';
  return {
    supply: `https://aptgin.com/home/gin05/gin0501${loc}`,
    population: `https://aptgin.com/home/gin04/gin0405${loc}`,
  };
});
const supply = computed(() => view.value.supply);
/** 빈 값은 단위 없이 '–' */
const n = (v: number | null, unit = '') => (v === null ? '–' : `${v.toLocaleString('ko-KR')}${unit}`);

/** 기준일이 속한 해와 다음 해 중에서 고른다. 예전에 고른 해가 둘 다 아니면 그것도 둔다 */
const thisYear = computed(() => Number((nowYm.value ?? String(new Date().getFullYear())).slice(0, 4)));
const autoStart = computed(() => (nowYm.value ? defaultSupplyStart(nowYm.value) : thisYear.value));
const startOptions = computed(() =>
  [...new Set([thisYear.value, thisYear.value + 1, supply.value.years[0]!])].sort((a, b) => a - b),
);
const startYear = computed({
  get: () => supply.value.years[0]!,
  // 자동으로 정한 해를 고르면 비워 둔다(빈 보고서는 저장하지 않는다)
  set: (y: number) => (loc.value.supply.startYear = y === autoStart.value ? null : y),
});
function setMoveIn(year: number, v: number | null) {
  const moveIns = loc.value.supply.moveIns;
  if (v === null) delete moveIns[year];
  else moveIns[year] = v;
}

const transitSource = computed(() =>
  defaults.value.transit?.via ? `${defaults.value.transit.via} 기준 추정(걷는 시간 포함)` : TRANSIT_SOURCE,
);
</script>

<template>
  <ReportPart :part="1" :week="1" title="입지분석">
    <ReportItem title="1. 직장" basis="기준: 종사자수" :grade="grades.job" :criteria="CRITERIA.job">
      <label class="row">
        <span>{{ complex.sigungu }} 종사자수</span>
        <span class="field">
          <FormNumberField
            v-model="loc.workers"
            :label="`${complex.sigungu} 종사자수`"
            unit="명"
            placeholder="예) 146,383"
            :auto="defaults.workers"
            :auto-source="complex.workers?.source"
          />
        </span>
      </label>
      <template #help>
        <template v-if="complex.workers">
          교재 직장 데이터의 {{ complex.sigungu }} 종사자수를 넣어 두었어요.
        </template>
        <template v-else-if="complex.sido === '인천' && ['제물포구', '영종구', '검단구'].includes(complex.sigungu)">
          {{ complex.sigungu }}는 2026년 7월 개편으로 생긴 구라 교재 직장 데이터에 없어요. 옛 구(중구·동구·서구) 값을 참고해 넣어 주세요.
        </template>
        <template v-else>직장 데이터는 1주차 강의 [교재 다운로드]에서 받을 수 있어요. 해당 구의 종사자수를 넣으면 등급이 매겨져요.</template>
        <ReportLinks :links="links.job" />
      </template>
    </ReportItem>

    <ReportItem title="2. 교통" basis="기준: 주요 업무지구까지 대중교통 이동시간" :grade="grades.transit" :criteria="CRITERIA.transit">
      <div class="grid3">
        <label v-for="d in DESTINATIONS" :key="d.key" class="stack">
          <span>
            {{ d.name }}
            <a class="link no-print" :href="kakaoRoute(d)" target="_blank" rel="noopener">길찾기 ↗</a>
          </span>
          <FormNumberField
            v-model="loc.transit[d.key]"
            :label="`${d.name}까지 분`"
            unit="분"
            :placeholder="PLACEHOLDER[d.key]"
            :auto="defaults.transit?.[d.key]"
            :auto-source="transitSource"
          />
        </label>
      </div>
      <template #help>
        <template v-if="defaults.transit?.via">
          {{ defaults.transit.via }}에서 잰 카카오 대중교통 시간에 역까지 걷는 시간과 역에 들어가는 시간을 더한 추정이에요. 단지에서 직접 잰 값으로 차츰 바뀌어요.
        </template>
        <template v-else-if="defaults.transit">카카오 대중교통 길찾기가 맨 위에 보여 주는 추천 경로 시간으로 채웠어요. 출발 시각에 따라 달라질 수 있어 길찾기로 한 번 확인해 보세요.</template>
        <template v-else>카카오맵 길찾기에서 대중교통 시간을 확인하세요.</template> A등급은 둘 중 하나만 맞아도 돼요(강남 1시간 이내 또는 여의도·시청 30분 이내).
        <ReportLinks :links="links.transit" />
      </template>
    </ReportItem>

    <ReportItem title="3. 학군" basis="기준: 인근 중학교 학업성취도" :grade="grades.school" :criteria="CRITERIA.school">
      <div class="grid2">
        <label class="stack">
          <span>가장 가까운 중학교</span>
          <FormTextField
            v-model="loc.school.name"
            label="가장 가까운 중학교"
            placeholder="예) 동대문중학교"
            :auto="defaults.schoolName"
            :auto-source="KAKAO"
          />
        </label>
        <label class="stack">
          <span>학업성취도</span>
          <FormNumberField
            v-model="loc.school.achievement"
            label="학업성취도"
            unit="%"
            placeholder="예) 63.8"
            decimal
            :auto="defaults.schoolAchievement"
            :auto-source="defaults.schoolSource"
          />
        </label>
      </div>
      <p v-if="defaults.schoolSpecialHigh !== undefined" class="found muted">
        {{ loc.school.name.trim() || defaults.schoolName }} 특목고 진학률 <strong>{{ defaults.schoolSpecialHigh }}%</strong>
        · 참고용이라 등급에는 들어가지 않아요
      </p>
      <p v-if="found?.school" class="found no-print muted">
        카카오맵에서 찾은 가장 가까운 중학교: {{ found.school.name }} {{ distanceLabel(found.school.distance) }}
      </p>
      <template #help>
        <template v-if="defaults.schoolAchievement !== undefined">
          학업성취도와 특목고 진학률은 {{ defaults.schoolSource }} 기준이에요. 학업성취도는 정수로 반올림된 값이라 가이드가 쓰는 아실 값과 조금 다를 수 있으니
          <a class="link" href="https://asil.kr/asil/" target="_blank" rel="noopener">아실 ↗</a>의 [학군]에서 한 번 확인해 보세요.
        </template>
        <template v-else>
          <a class="link" href="https://asil.kr/asil/" target="_blank" rel="noopener">아실 ↗</a>에서 [학군]을 고르고,
          지도에서 단지와 가장 가까운 중학교의 학업성취도를 확인하세요.
        </template>
        <ReportLinks :links="links.school" />
      </template>
    </ReportItem>

    <ReportItem title="4. 환경" basis="기준: 단지 반경 1km 안 편의시설" :grade="grades.environment" :criteria="CRITERIA.environment">
      <div class="grid2">
        <label class="stack">
          <span>백화점</span>
          <FormTextField
            v-model="loc.environment.departmentStores"
            label="백화점"
            placeholder="예) 롯데백화점 청량리점 · 없으면 '없음'"
            :auto="defaults.departmentStores"
            :auto-source="KAKAO"
          />
        </label>
        <label class="stack">
          <span>대형마트</span>
          <FormTextField
            v-model="loc.environment.marts"
            label="대형마트"
            placeholder="예) 롯데마트, 홈플러스 · 없으면 '없음'"
            :auto="defaults.marts"
            :auto-source="KAKAO"
          />
        </label>
      </div>
      <p v-if="found" class="found no-print muted">
        카카오맵 1km 안 · 백화점 {{ withDistance(found.departmentStores) }} · 대형마트 {{ withDistance(found.marts) }}
        <template v-if="!found.departmentStores.length && found.nearestDepartmentStore">
          (가장 가까운 백화점은 {{ found.nearestDepartmentStore.name }} {{ distanceLabel(found.nearestDepartmentStore.distance) }})
        </template>
      </p>
      <template #help>
        여러 곳이면 쉼표로 나눠 쓰세요. 백화점은
        <a class="link" :href="kakaoSearch(`${complex.sigungu} 백화점`)" target="_blank" rel="noopener">‘{{ complex.sigungu }} 백화점’ ↗</a>으로 검색하고,
        대형마트는 카카오맵 [주변] 탭에서 찾아요. 1km 안인지는 카카오맵 [반경재기]로 확인해요.
        <ReportLinks :links="links.environment" />
      </template>
    </ReportItem>

    <ReportItem title="5. 공급" basis="기준: 연 적정수요 대비 연평균 입주량" :grade="grades.supply" :criteria="CRITERIA.supply">
      <label class="row">
        <span>{{ complex.sigungu }} 인구수</span>
        <span class="field">
          <FormNumberField
            v-model="loc.supply.population"
            :label="`${complex.sigungu} 인구수`"
            unit="명"
            placeholder="예) 248,585"
            :auto="defaults.population"
            :auto-source="defaults.supplySource"
          />
        </span>
      </label>
      <div class="stack">
        <span>
          3년 입주량
          <select v-model="startYear" class="input year no-print" aria-label="입주량을 세는 해">
            <option v-for="y in startOptions" :key="y" :value="y">{{ y }}~{{ y + SUPPLY_YEARS - 1 }}년</option>
          </select>
        </span>
        <div class="grid3">
          <label v-for="(y, i) in supply.years" :key="y" class="stack sub">
            <span>{{ y }}년</span>
            <FormNumberField
              :model-value="loc.supply.moveIns[y] ?? null"
              :label="`${complex.sigungu} ${y}년 입주량`"
              unit="세대"
              placeholder="예) 640"
              :auto="defaults.moveIns?.[y]"
              :auto-source="defaults.supplySource"
              @update:model-value="setMoveIn(y, $event)"
            />
          </label>
        </div>
      </div>
      <dl class="calc">
        <div>
          <dt>연 적정수요</dt>
          <dd>
            인구수 × {{ DEMAND_RATE * 100 }}% = <strong>{{ n(supply.demand, '세대') }}</strong>
          </dd>
        </div>
        <div>
          <dt>3년 입주량 합계</dt>
          <dd><strong>{{ n(supply.total, '세대') }}</strong></dd>
        </div>
        <div>
          <dt>연평균 입주량</dt>
          <dd>
            {{ n(supply.total) }} ÷ {{ SUPPLY_YEARS }}년 = <strong>{{ n(supply.average, '세대') }}</strong>
          </dd>
        </div>
        <div>
          <dt>연 적정수요 대비</dt>
          <dd>
            {{ n(supply.average) }} ÷ {{ n(supply.demand) }} = <strong>{{ supply.ratio === null ? '–' : ratioLabel(supply.ratio) }}</strong>
          </dd>
        </div>
      </dl>
      <template #help>
        <template v-if="complex.supplyStats">
          부동산지인의 {{ complex.sigungu }} 인구수(인구/세대수)와 연도별 입주물량(수요/입주, 분양과 임대 합)을
          {{ complex.supplyStats.at }}에 받아 채웠어요. 한 달마다 새로 받아요. 부동산지인 화면과 한 번 견줘 보고, 다르면 고쳐 쓰세요.
        </template>
        <template v-else>
          <a class="link" :href="aptgin.supply" target="_blank" rel="noopener">부동산지인 ↗</a>에서 {{ complex.sido }} {{ complex.sigungu }}를 골라
          인구수와 연도별 입주물량을 옮겨 적으세요. 입주가 없는 해는 0으로 적어요.
        </template>
        올해가 거의 지났으면 다음 해부터 3년을 세요(10월부터는 자동으로 다음 해부터 잡아요).
        <ReportLinks :links="[{ label: '부동산지인 수요/입주', href: aptgin.supply }, { label: '부동산지인 인구/세대수', href: aptgin.population }]" />
      </template>
    </ReportItem>

    <FormNote
      v-model="loc.opinion"
      label="입지분석한 아파트 가치판단"
      placeholder="예) 주요 업무지구까지 모두 1시간 내외라 강점이 있다. 백화점과 마트가 있어 생활환경도 좋다. 다만 학군이 아쉽다."
    />
    <FormNote v-model="loc.reflection" label="이번 주 나의 생각과 느낀점" />
  </ReportPart>
</template>

<style scoped>
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  font-weight: 600;
}

.field {
  width: 200px;
}

.stack {
  display: grid;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
}

.stack > span:first-child {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.year {
  width: auto;
  height: 32px;
  padding: 0 8px;
  font-size: 13px;
  font-weight: 500;
}

.sub {
  font-weight: 500;
}

.calc {
  display: grid;
  gap: 4px;
  margin: 0;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  font-size: 13px;
}

.calc > div {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 12px;
}

.calc dt {
  color: var(--text-2);
}

.calc dd {
  margin: 0;
}

.found {
  margin-top: 8px;
  font-size: 13px;
}

.grid2,
.grid3 {
  display: grid;
  gap: 12px;
}

.grid2 {
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
}

.grid3 {
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
}
</style>
