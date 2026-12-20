// 실데이터 수집 전에 쓰는 샘플 데이터. 단지명은 모두 가상이고 가격·세대수도 지어낸 값이다.
// 출력 형식은 수집기(scripts/collect/build.ts)가 만드는 것과 같다.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { monthRange, toIndex } from '../shared/month';
import type { AptType, Complex, ComplexSummary, DataIndex, DataMeta } from '../shared/types';

const UPDATED_AT = '2026-12-08';
const MONTHS = monthRange('202101', '202611');

// 고정 시드 난수: 다시 돌려도 같은 데이터가 나온다
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function poisson(rand: () => number, lambda: number) {
  const l = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rand();
  } while (p > l);
  return k - 1;
}

// 기준점 사이를 선형으로 잇는 가격 지수
function curve(knots: [string, number][]) {
  const pts = knots.map(([ym, v]) => [toIndex(ym), v]);
  return (ym: string) => {
    const i = toIndex(ym);
    if (i <= pts[0][0]) return pts[0][1];
    for (let k = 1; k < pts.length; k++) {
      if (i <= pts[k][0]) {
        const [x0, y0] = pts[k - 1];
        const [x1, y1] = pts[k];
        return y0 + ((y1 - y0) * (i - x0)) / (x1 - x0);
      }
    }
    return pts[pts.length - 1][1];
  };
}

// 거래량: 2021 활발 → 2022 급감 → 2023 이후 회복
function volume(ym: string) {
  if (ym < '202201') return 1.0;
  if (ym < '202301') return 0.35;
  if (ym < '202407') return 0.7;
  return 0.85;
}

interface SampleComplex extends Omit<ComplexSummary, 'areas'> {
  base: number;
  areas: [area: number, supply: number | null][];
  peak: string;
  up: number;
  down: number;
  now: number;
  lambda: number;
  lastSale?: string;
}

const COMPLEXES: SampleComplex[] = [
  { key: '11230-0101', name: '새빛센트럴', sido: '서울', sigungu: '동대문구', dong: '답십리동', year: 2005, households: 1212,
    base: 82000, areas: [[59.96, 79.1], [84.97, 112.4], [114.8, 146.2]], peak: '202110', up: 0.36, down: 0.27, now: 0.12, lambda: 3 },
  { key: '11200-0102', name: '강변숲', sido: '서울', sigungu: '성동구', dong: '옥수동', year: 1999, households: 864,
    base: 128000, areas: [[59.8, 81.5], [84.6, 109.9]], peak: '202112', up: 0.32, down: 0.22, now: 0.24, lambda: 2.4 },
  { key: '41135-0103', name: '푸른솔마을1단지', sido: '경기', sigungu: '성남시 분당구', dong: '정자동', year: 1994, households: 1516,
    base: 98000, areas: [[58.0, 75.2], [84.9, 108.6], [131.4, 158.1]], peak: '202201', up: 0.38, down: 0.25, now: 0.18, lambda: 2.8 },
  { key: '41590-0104', name: '도담그린빌', sido: '경기', sigungu: '화성시', dong: '청계동', year: 2015, households: 692,
    base: 78000, areas: [[74.9, 99.4], [84.9, 112.0]], peak: '202109', up: 0.48, down: 0.36, now: 0.06, lambda: 3.5 },
  { key: '28185-0105', name: '한결파크뷰', sido: '인천', sigungu: '연수구', dong: '송도동', year: 2017, households: 2034,
    base: 72000, areas: [[84.9, 113.7], [99.7, null]], peak: '202108', up: 0.5, down: 0.4, now: 0.02, lambda: 2.6 },
  { key: '11440-0106', name: '미리내타워', sido: '서울', sigungu: '마포구', dong: '공덕동', year: 2010, households: 438,
    base: 105000, areas: [[59.9, 80.3], [84.9, 111.2]], peak: '202111', up: 0.3, down: 0.2, now: 0.21, lambda: 2.2 },
  { key: '41285-0107', name: '솔내음마을3단지', sido: '경기', sigungu: '고양시 일산동구', dong: '마두동', year: 1992,
    base: 52000, areas: [[49.9, null], [84.8, null]], peak: '202110', up: 0.28, down: 0.24, now: -0.02, lambda: 0.45, lastSale: '202604' },
  { key: '27260-0108', name: '다온리버뷰', sido: '대구', sigungu: '수성구', dong: '범어동', year: 2009, households: 1128,
    base: 88000, areas: [[84.9, 114.3], [134.9, 171.5]], peak: '202106', up: 0.22, down: 0.3, now: -0.08, lambda: 1.8 },
  { key: '11350-0109', name: '새빛빌리지', sido: '서울', sigungu: '노원구', dong: '상계동', year: 1988, households: 2830,
    base: 52000, areas: [[41.3, 56.8], [58.0, 76.9]], peak: '202110', up: 0.42, down: 0.33, now: 0.03, lambda: 4.2 },
  { key: '26350-0110', name: '강변마을', sido: '부산', sigungu: '해운대구', dong: '우동', year: 2002, households: 312,
    base: 61000, areas: [[84.9, 110.5]], peak: '202111', up: 0.26, down: 0.24, now: -0.01, lambda: 1.5 },
];

function makeType(c: SampleComplex, [area, supply]: [number, number | null], seed: number): AptType {
  const rand = rng(seed);
  const peakV = 1 + c.up;
  const troughV = peakV - c.down;
  const sale = curve([
    ['202101', 1],
    [c.peak, peakV],
    ['202301', troughV],
    ['202406', troughV + (1 + c.now - troughV) * 0.4],
    ['202611', 1 + c.now],
  ]);
  const jeonseRatio = curve([['202101', 0.58], ['202109', 0.6], ['202301', 0.5], ['202611', 0.55]]);
  const base = c.base * (area / 84.9) ** 0.9;

  const S: AptType['S'] = {};
  const J: AptType['J'] = {};
  for (const ym of MONTHS) {
    const n = c.lastSale && ym > c.lastSale ? 0 : poisson(rand, c.lambda * volume(ym));
    if (n > 0) {
      let sum = 0;
      for (let i = 0; i < n; i++) sum += Math.round((base * sale(ym) * (1 + (rand() - 0.5) * 0.07)) / 50) * 50;
      S[ym] = [sum, n];
    }
    const nj = poisson(rand, c.lambda * 1.4);
    if (nj > 0) {
      let sum = 0;
      for (let i = 0; i < nj; i++) {
        sum += Math.round((base * sale(ym) * jeonseRatio(ym) * (1 + (rand() - 0.5) * 0.1)) / 50) * 50;
      }
      J[ym] = [sum, nj];
    }
  }
  return { area, supply, S, J };
}

/** out(보통 public/data)에 샘플 데이터를 쓰고 단지 수를 돌려준다 */
export function writeSample(out: string): number {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, 'apt'), { recursive: true });

  const index: ComplexSummary[] = [];
  COMPLEXES.forEach((c, ci) => {
    const { key, name, sido, sigungu, dong, year, households } = c;
    const types = c.areas.map((a, ai) => makeType(c, a, (ci + 1) * 1000 + ai));
    index.push({ key, name, sido, sigungu, dong, year, households, areas: types.map((t) => t.area) });
    const complex: Complex = { key, name, sido, sigungu, dong, year, households, types };
    writeFileSync(join(out, 'apt', `${key}.json`), JSON.stringify(complex));
  });
  const meta: DataMeta = { updatedAt: UPDATED_AT, sample: true };
  writeFileSync(join(out, 'meta.json'), JSON.stringify(meta));
  writeFileSync(join(out, 'index.json'), JSON.stringify({ ...meta, complexes: index } satisfies DataIndex));

  return index.length;
}
