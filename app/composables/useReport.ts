// 보고서 화면 전체가 함께 쓰는 값. 보고서 페이지가 provideReport로 만들고, 각 파트가 useReport로 꺼내 쓴다.
//
//   draft  사용자가 적은 값. 각 파트는 v-model로 여기에 직접 쓴다(쓰면 바로 저장된다).
//   view   draft와 단지 데이터로 계산한 값(등급·시세·수익률). 읽기만 한다.
//   nearby 카카오맵으로 찾은 단지 위치와 주변 시설. 칸을 채우는 '제안'으로만 쓴다.
//
// 파트마다 props로 넘기면 칸 하나 늘 때마다 페이지까지 이벤트를 올려야 해서, 보고서 하나를 하나의 상태로 본다.

import {
  withArea, withoutPicks, withPick, withPrice, type PointKey, type PriceOverride, type ReportDraft,
} from '#shared/report/draft';
import { buildReport, type ReportView } from '#shared/report/report';
import type { Complex, YM } from '#shared/types';
import type { InjectionKey, Ref } from 'vue';
import type { NearbyState } from './useNearby';

interface ReportContext {
  draft: Ref<ReportDraft>;
  view: Readonly<Ref<ReportView>>;
  nearby: Readonly<Ref<NearbyState>>;
  selectArea(area: string): void;
  pickMonth(kind: 'peak' | 'trough', ym: YM): void;
  clearPicks(): void;
  setPrice(key: PointKey, field: keyof PriceOverride, value: number | undefined): void;
}

const KEY: InjectionKey<ReportContext> = Symbol('report');

export function provideReport(complex: Complex, draft: Ref<ReportDraft>, nowYm: Ref<YM | undefined>): ReportContext {
  const ctx: ReportContext = {
    draft,
    view: computed(() => buildReport(complex, draft.value, nowYm.value)),
    nearby: useNearby(complex),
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
