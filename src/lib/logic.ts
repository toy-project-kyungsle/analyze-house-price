// 기준 시점(전고점·전저점·현재)과 수익률 계산. 모든 금액은 만원 단위다.

import { addMonths, diffMonths, maxYm, monthRange } from './month';
import type { AptType, Series, YM } from './types';

export const PEAK_RANGE: [YM, YM] = ['202101', '202212'];
export const TROUGH_MIN: YM = '202201';
export const TROUGH_END: YM = '202412';
export const JEONSE_RADIUS = 6;
export const PICK_RADIUS = 3;
export const STALE_MONTHS = 6;

export const DEFAULT_LTV = 0.7;
export const DEFAULT_LOAN_LIMIT = 60000;

export type PointKind = 'peak' | 'trough' | 'current';
export type Picks = Partial<Record<'peak' | 'trough', YM>>;

export interface MonthValue {
  ym: YM;
  avg: number;
  count: number;
}

export interface Point {
  /** 요청한 달(직접 고른 달이면 그 달) */
  ym: YM;
  /** 실제로 쓴 매매 달 */
  sale: MonthValue;
  jeonse: MonthValue | null;
}

export type Warning =
  | { code: 'no-sale' }
  | { code: 'stale'; months: number; ym: YM }
  | { code: 'thin-peak'; ym: YM }
  | { code: 'thin-trough'; ym: YM };

export interface Analysis {
  peak: Point | null;
  trough: Point | null;
  current: Point | null;
  warnings: Warning[];
}

export function avgOf(series: Series, ym: YM): number | null {
  const v = series[ym];
  return v && v[1] > 0 ? v[0] / v[1] : null;
}

export function round100(v: number): number {
  return Math.round(v / 100) * 100;
}

export function totalCount(series: Series): number {
  return Object.values(series).reduce((acc, v) => acc + v[1], 0);
}

/** 2021.01~2022.12 중 월평균 매매가가 가장 높은 달. 같으면 앞쪽 달. */
export function findPeak(S: Series): YM | null {
  let best: YM | null = null;
  let bestAvg = -Infinity;
  for (const ym of monthRange(...PEAK_RANGE)) {
    const a = avgOf(S, ym);
    if (a !== null && a > bestAvg) {
      bestAvg = a;
      best = ym;
    }
  }
  return best;
}

/**
 * 전고점 다음 달(최소 2022.01)~2024.12에서 앞뒤 달을 합친 3개월 가중평균이 가장 낮은 달을 찾고,
 * 그 달 ±1개월 안에서 월평균이 실제로 가장 낮은 달로 맞춘다.
 * 3개월 창은 탐색 범위 안의 달만 합친다. 그래야 보정 단계가 범위 밖으로 나가지 않는다.
 */
export function findTrough(S: Series, peakYm: YM | null): YM | null {
  const from = maxYm(peakYm ? addMonths(peakYm, 1) : TROUGH_MIN, TROUGH_MIN);
  if (from > TROUGH_END) return null;
  const inRange = (ym: YM) => ym >= from && ym <= TROUGH_END;

  let center: YM | null = null;
  let centerAvg = Infinity;
  for (const ym of monthRange(from, TROUGH_END)) {
    let sum = 0;
    let cnt = 0;
    for (const d of [-1, 0, 1]) {
      const m = addMonths(ym, d);
      const v = S[m];
      if (inRange(m) && v) {
        sum += v[0];
        cnt += v[1];
      }
    }
    if (cnt > 0 && sum / cnt < centerAvg) {
      centerAvg = sum / cnt;
      center = ym;
    }
  }
  if (!center) return null;

  let pick: YM | null = null;
  let pickAvg = Infinity;
  for (const d of [-1, 0, 1]) {
    const m = addMonths(center, d);
    const a = inRange(m) ? avgOf(S, m) : null;
    if (a !== null && a < pickAvg) {
      pickAvg = a;
      pick = m;
    }
  }
  return pick;
}

/** 매매 거래가 있었던 가장 최근 달 */
export function findCurrent(S: Series): YM | null {
  let latest: YM | null = null;
  for (const [ym, v] of Object.entries(S)) {
    if (v[1] > 0 && (latest === null || ym > latest)) latest = ym;
  }
  return latest;
}

/** ym에서 가장 가까운, 거래가 있는 달(radius개월 이내). 거리가 같으면 앞쪽 달. */
export function nearestWithin(series: Series, ym: YM, radius: number): MonthValue | null {
  for (let d = 0; d <= radius; d++) {
    for (const m of d === 0 ? [ym] : [addMonths(ym, -d), addMonths(ym, d)]) {
      const v = series[m];
      if (v && v[1] > 0) return { ym: m, avg: v[0] / v[1], count: v[1] };
    }
  }
  return null;
}

/** 한 시점의 매매가·전세가. saleRadius는 고른 달에 매매가 없을 때 찾아볼 범위. 매매가를 못 찾으면 null. */
export function pointAt(S: Series, J: Series, ym: YM, saleRadius = 0): Point | null {
  const sale = nearestWithin(S, ym, saleRadius);
  if (!sale) return null;
  return { ym, sale, jeonse: nearestWithin(J, sale.ym, JEONSE_RADIUS) };
}

/** 평형 하나의 기준 시점 세 개와 경고. picks에 직접 고른 달이 있으면 자동 탐색 대신 쓴다. */
export function analyze(type: Pick<AptType, 'S' | 'J'>, { picks = {}, nowYm }: { picks?: Picks; nowYm?: YM } = {}): Analysis {
  const { S, J } = type;
  const peakYm = picks.peak ?? findPeak(S);
  const troughYm = picks.trough ?? findTrough(S, peakYm);
  const currentYm = findCurrent(S);

  const peak = peakYm ? pointAt(S, J, peakYm, picks.peak ? PICK_RADIUS : 0) : null;
  const trough = troughYm ? pointAt(S, J, troughYm, picks.trough ? PICK_RADIUS : 0) : null;
  const current = currentYm ? pointAt(S, J, currentYm) : null;

  const warnings: Warning[] = [];
  if (!current) {
    warnings.push({ code: 'no-sale' });
  } else if (nowYm && diffMonths(nowYm, current.sale.ym) > STALE_MONTHS) {
    warnings.push({ code: 'stale', months: diffMonths(nowYm, current.sale.ym), ym: current.sale.ym });
  }
  if (peak?.sale.count === 1) warnings.push({ code: 'thin-peak', ym: peak.sale.ym });
  if (trough?.sale.count === 1) warnings.push({ code: 'thin-trough', ym: trough.sale.ym });

  return { peak, trough, current, warnings };
}

export interface InvestResult {
  invest: number;
  profit: number;
  rate: number;
  jeonseRatio: number | null;
}

/** 갭투자: 투자금 = 매매가 − 전세가. 투자금이 0 이하면 수익률은 Infinity. */
export function investReturn({ buy, jeonse, current }: { buy: number; jeonse: number; current: number }): InvestResult {
  const invest = buy - jeonse;
  const profit = current - buy;
  return {
    invest,
    profit,
    rate: invest > 0 ? profit / invest : Infinity,
    jeonseRatio: buy > 0 ? jeonse / buy : null,
  };
}

export interface HomeResult {
  loan: number;
  equity: number;
  profit: number;
  rate: number;
}

/** 내집마련: 자기자본 = 매매가 − min(KB시세 × LTV, 대출 한도) */
export function homeReturn({
  buy, kb, current, ltv = DEFAULT_LTV, limit = DEFAULT_LOAN_LIMIT,
}: { buy: number; kb: number; current: number; ltv?: number; limit?: number }): HomeResult {
  const loan = Math.max(0, Math.min(kb * ltv, limit));
  const equity = buy - loan;
  const profit = current - buy;
  return { loan, equity, profit, rate: equity > 0 ? profit / equity : Infinity };
}

/** 매매 건수가 가장 많은 평형 */
export function busiestType<T extends Pick<AptType, 'S'>>(types: T[]): T | null {
  let best: T | null = null;
  for (const t of types) {
    if (!best || totalCount(t.S) > totalCount(best.S)) best = t;
  }
  return best;
}
