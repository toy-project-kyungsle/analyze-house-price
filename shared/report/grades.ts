// 입지 등급. 기준은 「아파트 수익률 보고서 가이드」의 표를 그대로 옮겼다.
// 값이 비어 있으면 등급도 매기지 않는다(null).

export type Grade = 'S' | 'A' | 'B' | 'C';

/** 큰 값이 좋은 지표: 기준값 이상이면 그 등급. thresholds는 S·A·B 순서 */
function byMinimum(value: number | null, [s, a, b]: [number, number, number]): Grade | null {
  if (value === null) return null;
  if (value >= s) return 'S';
  if (value >= a) return 'A';
  if (value >= b) return 'B';
  return 'C';
}

/** 직장: 구 종사자수 30만·20만·10만 명 이상 */
export function jobGrade(workers: number | null): Grade | null {
  return byMinimum(workers, [300_000, 200_000, 100_000]);
}

/** 학군: 가장 가까운 중학교 학업성취도(%) 95·90·85 이상 */
export function schoolGrade(achievement: number | null): Grade | null {
  return byMinimum(achievement, [95, 90, 85]);
}

export interface TransitMinutes {
  gangnam: number | null;
  yeouido: number | null;
  cityHall: number | null;
}

/**
 * 교통: 대중교통으로 주요 업무지구까지 걸리는 시간(분).
 *   S 강남 30분 이내
 *   A 강남 1시간 이내 또는 부도심(여의도·시청) 30분 이내
 *   B 부도심 1시간 이내
 *   C 그 외
 * 세 곳 중 하나라도 비어 있으면 매기지 않는다. 빈 칸 때문에 등급이 낮게 나오면 헷갈린다.
 */
export function transitGrade({ gangnam, yeouido, cityHall }: TransitMinutes): Grade | null {
  if (gangnam === null || yeouido === null || cityHall === null) return null;
  const subCenter = Math.min(yeouido, cityHall);
  if (gangnam <= 30) return 'S';
  if (gangnam <= 60 || subCenter <= 30) return 'A';
  if (subCenter <= 60) return 'B';
  return 'C';
}

/** 환경: 단지 1km 안의 백화점 2개 이상 S, 1개 A, 대형마트 1개 이상 B */
export function environmentGrade({ departmentStores, marts }: { departmentStores: number; marts: number }): Grade {
  if (departmentStores >= 2) return 'S';
  if (departmentStores >= 1) return 'A';
  if (marts >= 1) return 'B';
  return 'C';
}

/**
 * 공급: 연 적정수요 대비 연평균 입주량(배).
 *   S 0.5배 이하 · A 0.5배 초과~1배 이내 · B 1배 초과~2배 이내 · C 2배 초과
 * 입주가 적을수록 좋다(역전세 걱정이 적다).
 */
export function supplyGrade(ratio: number | null): Grade | null {
  if (ratio === null) return null;
  if (ratio <= 0.5) return 'S';
  if (ratio <= 1) return 'A';
  if (ratio <= 2) return 'B';
  return 'C';
}

/** 환금성 기준 세대수. 이보다 적으면 팔고 싶을 때 팔기 어렵다고 본다 */
export const LIQUID_HOUSEHOLDS = 300;
