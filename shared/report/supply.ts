// PART1 공급. 가이드 순서대로 계산한다(부동산지인에서 인구수와 연도별 입주물량을 옮겨 적는다).
//   1) 인구수
//   2) 연 적정수요 = 인구수 × 0.5%
//   3) 3년 입주량 합계
//   4) 연평균 입주량 = 3년 합계 ÷ 3
//   5) 연 적정수요 대비 연평균 입주량 = 연평균 입주량 ÷ 연 적정수요
//   6) 그 배율로 등급(grades.ts supplyGrade)
// 2)·4)는 가이드처럼 세대 단위로 반올림하고, 5)는 반올림한 두 값으로 나눈다. 사람이 손으로 계산한 값과 같아야 해서다.

import type { YM } from '../types';

export const DEMAND_RATE = 0.005;
export const SUPPLY_YEARS = 3;
/** 이 달부터는 올해가 거의 지났다고 보고 다음 해부터 센다 */
export const NEXT_YEAR_FROM_MONTH = 10;

/** 3년을 세기 시작할 해. 10~12월이면 다음 해부터 */
export function defaultSupplyStart(nowYm: YM): number {
  const year = Number(nowYm.slice(0, 4));
  return Number(nowYm.slice(4, 6)) >= NEXT_YEAR_FROM_MONTH ? year + 1 : year;
}

export const supplyYears = (start: number) => Array.from({ length: SUPPLY_YEARS }, (_, i) => start + i);

export interface SupplyView {
  /** 세는 해 3개 */
  years: number[];
  population: number | null;
  /** 해마다 입주량. 비어 있으면 null */
  moveIns: (number | null)[];
  /** 연 적정수요(세대). 인구수가 없으면 null */
  demand: number | null;
  /** 3년 입주량 합계. 한 해라도 비면 null */
  total: number | null;
  /** 연평균 입주량(세대) */
  average: number | null;
  /** 연 적정수요 대비 연평균 입주량(배) */
  ratio: number | null;
}

export function analyzeSupply(population: number | null, moveIns: Record<string, number | null>, start: number): SupplyView {
  const years = supplyYears(start);
  const values = years.map((y) => moveIns[y] ?? null);
  const demand = population === null ? null : Math.round(population * DEMAND_RATE);
  const total = values.every((v) => v !== null) ? values.reduce<number>((a, b) => a + b!, 0) : null;
  const average = total === null ? null : Math.round(total / SUPPLY_YEARS);
  const ratio = demand && average !== null ? average / demand : null;
  return { years, population, moveIns: values, demand, total, average, ratio };
}

/**
 * 1.1004 → '1.1배'. 소수 한 자리로 줄이면 등급 경계(0.5·1·2배)와 같아 보이는데 실제로는 넘거나 못 미치면
 * 한 자리 더 보여 준다(1.04배가 '1.0배'로 보이면서 B등급이면 헷갈린다).
 */
export function ratioLabel(r: number): string {
  const one = Math.round(r * 10) / 10;
  const onBoundary = [0.5, 1, 2].includes(one) && Math.abs(r - one) >= 0.005;
  return `${onBoundary ? r.toFixed(2) : one.toFixed(1)}배`;
}
