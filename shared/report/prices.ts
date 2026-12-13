// 보고서에 쓰는 시세. 실거래가로 찾은 전고점·전저점·현재 값에, 사용자가 고친 값(네이버 호가 등)을 덮는다.
// PART2의 '5년 간 시세 변화'와 수익률 표가 같은 값을 쓰도록 여기 한 곳에서 만든다.

import { homeReturn, investReturn, round100, type Analysis, type HomeResult, type InvestResult } from '../market';
import type { YM } from '../types';
import type { Loan, PointKey, PriceOverride } from './draft';

export interface PricePoint {
  /** 실제로 쓴 매매 거래의 달 */
  ym: YM;
  /** 만원 */
  sale: number;
  /** 만원. 앞뒤 6개월 안에 전세 거래가 없고 직접 넣지도 않았으면 null */
  jeonse: number | null;
  /** 실거래 평균(100만원 단위 반올림). 고친 값을 되돌릴 때 쓴다 */
  auto: { sale: number; jeonse: number | null };
}

export type PricePoints = Record<PointKey, PricePoint | null>;

export const POINT_KEYS: PointKey[] = ['current', 'peak', 'trough'];

export function pricePoints(analysis: Analysis, overrides: Partial<Record<PointKey, PriceOverride>>): PricePoints {
  const at = (key: PointKey): PricePoint | null => {
    const p = analysis[key];
    if (!p) return null;
    const auto = { sale: round100(p.sale.avg), jeonse: p.jeonse ? round100(p.jeonse.avg) : null };
    const o = overrides[key] ?? {};
    return { ym: p.sale.ym, sale: o.sale ?? auto.sale, jeonse: o.jeonse ?? auto.jeonse, auto };
  };
  return { current: at('current'), peak: at('peak'), trough: at('trough') };
}

export interface ScenarioReturn {
  buyAt: PointKey;
  /** 전세가를 모르면 투자 수익률을 낼 수 없다 */
  invest: InvestResult | null;
  home: HomeResult;
  /** 대출 계산에 쓴 KB시세 */
  kb: number;
}

/** 전고점·전저점에 샀다면. 현재 시세가 없으면 계산하지 않는다 */
export function scenarioReturns(
  points: PricePoints,
  overrides: Partial<Record<PointKey, PriceOverride>>,
  loan: Loan,
): ScenarioReturn[] {
  const current = points.current;
  if (!current) return [];
  const out: ScenarioReturn[] = [];
  for (const buyAt of ['peak', 'trough'] as const) {
    const p = points[buyAt];
    if (!p) continue;
    const kb = overrides[buyAt]?.kb ?? p.sale;
    out.push({
      buyAt,
      invest: p.jeonse === null ? null : investReturn({ buy: p.sale, jeonse: p.jeonse, current: current.sale }),
      home: homeReturn({ buy: p.sale, kb, current: current.sale, ltv: loan.ltv, limit: loan.limit }),
      kb,
    });
  }
  return out;
}
