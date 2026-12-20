// 보고서 화면 전체가 함께 쓰는 값. 보고서 페이지가 provideReport로 만들고, 각 파트가 useReport로 꺼내 쓴다.
//
//   draft    사용자가 적은 값. 각 파트는 v-model로 여기에 직접 쓴다(쓰면 바로 저장된다).
//   defaults 사람이 적지 않아도 채울 수 있는 값(세대수·교통 시간·학업성취도·주변 시설·인구수·입주물량). 빈 칸에 대신 보여 준다.
//   filled   draft의 빈 칸을 defaults로 채운 보고서. 등급과 제출용 글은 이걸로 만든다.
//   view     filled와 단지 데이터로 계산한 값(등급·시세·수익률). 읽기만 한다.
//   nearby   카카오맵으로 찾은 단지 위치와 주변 시설.
//   nowYm    데이터 기준일의 달. 공급을 어느 해부터 셀지 정할 때 쓴다.
//
// 파트마다 props로 넘기면 칸 하나 늘 때마다 페이지까지 이벤트를 올려야 해서, 보고서 하나를 하나의 상태로 본다.

import {
  withArea, withoutPicks, withPick, withPrice, type PointKey, type PriceOverride, type ReportDraft,
} from '#shared/report/draft';
import type { ReportDefaults } from '#shared/report/defaults';
import { withDefaults } from '#shared/report/defaults';
import { namesText } from '#shared/report/nearby';
import { buildReport, type ReportView } from '#shared/report/report';
import { findSchool, schoolKey } from '#shared/report/schools';
import type { Complex, YM } from '#shared/types';
import type { InjectionKey, Ref } from 'vue';
import type { NearbyState } from './useNearby';
import type { SchoolTable } from './useSchools';

interface ReportContext {
  draft: Ref<ReportDraft>;
  defaults: Readonly<Ref<ReportDefaults>>;
  filled: Readonly<Ref<ReportDraft>>;
  view: Readonly<Ref<ReportView>>;
  nearby: Readonly<Ref<NearbyState>>;
  nowYm: Readonly<Ref<YM | undefined>>;
  selectArea(area: string): void;
  pickMonth(kind: 'peak' | 'trough', ym: YM): void;
  clearPicks(): void;
  setPrice(key: PointKey, field: keyof PriceOverride, value: number | undefined): void;
}

const KEY: InjectionKey<ReportContext> = Symbol('report');

/**
 * 단지 데이터와 카카오맵에서 찾은 값으로 기본값을 만든다.
 * 학업성취도는 보고서의 중학교(적은 이름, 없으면 카카오가 찾은 곳)를 표에서 찾아 채운다
 */
/** '202611' → '2026.11' */
const ymDot = (ym: string) => `${ym.slice(0, 4)}.${ym.slice(4, 6)}`;

function defaultsOf(complex: Complex, nearby: NearbyState, schools: SchoolTable | null, typedSchool: string): ReportDefaults {
  const found = nearby.status === 'ready' ? nearby.found : null;
  const schoolName = typedSchool.trim() || found?.school?.name || '';
  // 카카오가 찾은 학교와 같은 이름이면 그 자리로도 찾는다(표와 카카오의 이름이 조금 다를 때)
  const kakaoSchool = found?.school && schoolKey(found.school.name) === schoolKey(schoolName) ? found.school : null;
  const center = nearby.status === 'ready' ? nearby.center : null;
  const school = schools && schoolName ? findSchool(schools.schools, schoolName, center, kakaoSchool) : null;
  return {
    households: complex.households,
    workers: complex.workers?.value,
    transit: complex.transit,
    schoolName: found?.school?.name,
    schoolAchievement: school?.achievement ?? undefined,
    schoolSource: school ? `${schools!.source}, ${schools!.fetchedAt}` : undefined,
    schoolSpecialHigh: school?.specialHigh ?? undefined,
    departmentStores: found ? namesText(found.departmentStores) : undefined,
    marts: found ? namesText(found.marts) : undefined,
    population: complex.supplyStats?.population,
    moveIns: complex.supplyStats?.moveIns,
    supplySource: complex.supplyStats
      ? `부동산지인 (인구 ${ymDot(complex.supplyStats.populationYm)} 행정안전부 기준, ${complex.supplyStats.at} 받음)`
      : undefined,
  };
}

export function provideReport(complex: Complex, draft: Ref<ReportDraft>, nowYm: Ref<YM | undefined>): ReportContext {
  const nearby = useNearby(complex);
  const schools = useSchools();
  const defaults = computed(() => defaultsOf(complex, nearby.value, schools.value, draft.value.location.school.name));
  const filled = computed(() => withDefaults(draft.value, defaults.value));
  const ctx: ReportContext = {
    draft,
    defaults,
    filled,
    view: computed(() => buildReport(complex, filled.value, nowYm.value)),
    nearby,
    nowYm,
    selectArea(area) {
      draft.value = withArea(draft.value, area);
    },
    pickMonth(kind, ym) {
      draft.value = withPick(draft.value, kind, ym);
    },
    clearPicks() {
      draft.value = withoutPicks(draft.value);
    },
    setPrice(key, field, value) {
      draft.value = withPrice(draft.value, key, field, value);
    },
  };
  provide(KEY, ctx);
  return ctx;
}

export function useReport(): ReportContext {
  const ctx = inject(KEY);
  if (!ctx) throw new Error('useReport는 보고서 페이지 안에서만 쓸 수 있어요');
  return ctx;
}
