// 금액은 만원 단위 숫자로 들고 다니고, 화면에 낼 때만 바꾼다.

const nf = new Intl.NumberFormat('ko-KR');

/** 84500 → "84,500" */
export function manwon(n: number): string {
  return nf.format(Math.round(n));
}

/** 84500 → "8억 4,500만", 80000 → "8억", 4500 → "4,500만" */
export function eok(n: number): string {
  const v = Math.abs(Math.round(n));
  if (v === 0) return '0원';
  const sign = n < 0 ? '-' : '';
  const e = Math.floor(v / 10000);
  const m = v % 10000;
  if (e && m) return `${sign}${e}억 ${nf.format(m)}만`;
  if (e) return `${sign}${e}억`;
  return `${sign}${nf.format(m)}만`;
}

export function signed(n: number, f: (n: number) => string = eok): string {
  return n > 0 ? `+${f(n)}` : f(n);
}

export function pct(r: number, digits = 1): string {
  if (!Number.isFinite(r)) return '무한대';
  const s = (r * 100).toFixed(digits);
  return r > 0 ? `+${s}%` : `${s}%`;
}

export function ratio(r: number | null | undefined): string {
  return r == null || !Number.isFinite(r) ? '–' : `${Math.round(r * 100)}%`;
}

/**
 * 사용자가 입력한 금액을 만원 단위로 읽는다.
 * "84,500" · "84500만" · "8억 4500" · "8.45억" 모두 받는다. 못 읽으면 null.
 */
export function parseAmount(str: string): number | null {
  const s = str.replace(/[,\s원]/g, '');
  if (!s) return null;
  const withEok = s.match(/^(-?\d+(?:\.\d+)?)억(?:(\d+(?:\.\d+)?)만?)?$/);
  if (withEok) return Math.round(Number(withEok[1]) * 10000 + Number(withEok[2] ?? 0));
  const plain = s.match(/^(-?\d+(?:\.\d+)?)만?$/);
  if (plain) return Math.round(Number(plain[1]));
  return null;
}
