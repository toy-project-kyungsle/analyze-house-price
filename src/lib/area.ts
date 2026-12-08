// 평형 환산. 건축물대장 공급면적이 있으면 그걸로, 없으면 전용면적으로 범위를 추정한다.

export const PYEONG = 3.3058;

export function estimateRange(exclusive: number): [number, number] {
  return [(exclusive * 1.05 + 17) / PYEONG, (exclusive * 1.1 + 22) / PYEONG];
}

export interface AreaInfo {
  exact: boolean;
  label: string;
}

export function areaInfo(exclusive: number, supply: number | null): AreaInfo {
  if (supply) return { exact: true, label: `${Math.round(supply / PYEONG)}평` };
  const [lo, hi] = estimateRange(exclusive);
  const a = Math.round(lo);
  const b = Math.round(hi);
  return { exact: false, label: a === b ? `약 ${a}평` : `${a}~${b}평` };
}
