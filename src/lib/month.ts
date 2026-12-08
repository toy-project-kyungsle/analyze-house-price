// 월은 'YYYYMM' 문자열로 다룬다. 계산할 때만 정수 인덱스(년*12 + 월-1)로 바꾼다.

import type { YM } from './types';

export function toIndex(ym: YM): number {
  return Number(ym.slice(0, 4)) * 12 + Number(ym.slice(4, 6)) - 1;
}

export function fromIndex(i: number): YM {
  const y = Math.floor(i / 12);
  const m = (i % 12) + 1;
  return `${y}${String(m).padStart(2, '0')}`;
}

export function addMonths(ym: YM, n: number): YM {
  return fromIndex(toIndex(ym) + n);
}

export function diffMonths(a: YM, b: YM): number {
  return toIndex(a) - toIndex(b);
}

/** from부터 to까지(양 끝 포함) 모든 달 */
export function monthRange(from: YM, to: YM): YM[] {
  const out: YM[] = [];
  for (let i = toIndex(from), end = toIndex(to); i <= end; i++) out.push(fromIndex(i));
  return out;
}

export function maxYm(a: YM, b: YM): YM {
  return a >= b ? a : b;
}

export const isYm = (s: string | null | undefined): s is YM => !!s && /^\d{6}$/.test(s);

/** '2021.10' */
export function ymLabel(ym: YM): string {
  return `${ym.slice(0, 4)}.${ym.slice(4, 6)}`;
}
