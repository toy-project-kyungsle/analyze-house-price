// 시군구별 종사자수: 교재 직장 데이터(workers.json)를 단지의 시군구와 맞춘다. 보고서 '직장' 칸의 기본값.
//
// workers.json은 교재 표(xlsx)를 옮긴 것이라 손으로 바꾼다. 형식: { source, bySido: { '서울': { '동대문구': 145777 } } }
// 경기는 '수원시 장안구'처럼 시 아래 구까지 있고, 구가 없는 시는 시 값을 쓴다.
// 인천 제물포구·영종구·검단구(2026년 7월 개편)는 교재에 없어서 비워 둔다.

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export interface WorkersFile {
  source: string;
  bySido: Record<string, Record<string, number>>;
}

const FILE = fileURLToPath(new URL('./workers.json', import.meta.url));

export function loadWorkers(): WorkersFile | null {
  return existsSync(FILE) ? (JSON.parse(readFileSync(FILE, 'utf8')) as WorkersFile) : null;
}

/** 단지의 시군구 이름으로 찾는다. '부천시 원미구'가 없으면 '부천시'로 */
export function lookupWorkers(bySido: WorkersFile['bySido'], sido: string, sigungu: string): number | undefined {
  const table = bySido[sido];
  if (!table) return undefined;
  return table[sigungu] ?? table[sigungu.split(' ')[0]!];
}
