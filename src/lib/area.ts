// 평형 환산. 건축물대장 공급면적이 있으면 그걸로, 없으면 추정한다.
//
// 추정 순서
//   1. 같은 단지에 공급면적을 아는 평형이 있으면 그 단지의 공급/전용 비율로 → "약 N평"
//   2. 없으면 실측 공급면적 1,137건에 맞춘 식(공급 ≈ 1.177 × 전용 + 6.0)의 ±4% → "N~M평"
// 원본 앱의 식((전용×1.05+17) ~ (전용×1.10+22))은 30㎡ 미만 평형의 98%를 부풀려서 바꿨다.

export const PYEONG = 3.3058;

const FIT_SLOPE = 1.177;
const FIT_INTERCEPT = 6.0;
const FIT_SPREAD = 0.04;

export function estimateRange(exclusive: number): [number, number] {
  const center = (exclusive * FIT_SLOPE + FIT_INTERCEPT) / PYEONG;
  return [center * (1 - FIT_SPREAD), center * (1 + FIT_SPREAD)];
}

export interface AreaInfo {
  exact: boolean;
  label: string;
}

/** 단지 안에서 공급면적을 아는 평형들의 공급/전용 비율 중앙값. 없으면 null */
export function complexRatio(types: { area: number; supply: number | null }[]): number | null {
  const rs = types.filter((t) => t.supply).map((t) => t.supply! / t.area).sort((a, b) => a - b);
  return rs.length ? rs[rs.length >> 1] : null;
}

export function areaInfo(exclusive: number, supply: number | null, ratio: number | null = null): AreaInfo {
  if (supply) return { exact: true, label: `${Math.round(supply / PYEONG)}평` };
  if (ratio) return { exact: false, label: `약 ${Math.round((exclusive * ratio) / PYEONG)}평` };
  const [lo, hi] = estimateRange(exclusive);
  const a = Math.round(lo);
  const b = Math.round(hi);
  return { exact: false, label: a === b ? `약 ${a}평` : `${a}~${b}평` };
}
