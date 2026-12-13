// 시군구별 종사자수(통계청 전국사업체조사)를 KOSIS에서 받아 data/workers.json에 둔다. 보고서 '직장' 칸의 기본값.
//
//   KOSIS_API_KEY=... npm run workers            표를 찾아 받는다
//   KOSIS_API_KEY=... npm run workers -- --list  찾은 표 목록과 표 구성만 보여 준다
//
// 1년에 한 번 바뀌는 자료라, 받은 지 30일이 안 됐으면 건너뛴다(--force로 다시 받기).
// 표 ID를 박아 두지 않고 검색하는 이유: KOSIS 표 ID는 밖에서 확인할 길이 없고 해마다 새 표가 생기기도 한다.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs, ROOT } from './cli';
import { chooseTable, pickParams, workersBySigungu, type KosisMeta, type KosisRow, type KosisTable } from './kosis';

const HOST = 'https://kosis.kr/openapi';
const FRESH_DAYS = 30;

export interface WorkersFile {
  /** 기준 연도 '2023' */
  year: string;
  tblId: string;
  tblNm: string;
  at: string;
  /** '서울' → '동대문구' → 종사자수 */
  bySido: Record<string, Record<string, number>>;
}

async function get<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = `${HOST}/${path}?${new URLSearchParams({ ...params, format: 'json', jsonVD: 'Y' })}`;
  const res = await fetch(url);
  const text = await res.text();
  // KOSIS는 JSON 키에 따옴표를 빼먹은 응답을 줄 때가 있어 jsonVD=Y를 붙인다. 오류도 200으로 온다
  const body = JSON.parse(text);
  if (!Array.isArray(body)) throw new Error(`KOSIS ${path}: ${text.slice(0, 200)}`);
  return body as T;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const key = process.env.KOSIS_API_KEY?.trim();
  if (!key) return console.log('KOSIS_API_KEY가 없어 종사자수는 건너뛰어요');

  const file = join(ROOT, 'data', 'workers.json');
  if (!args.force && !args.list && existsSync(file)) {
    const saved = JSON.parse(readFileSync(file, 'utf8')) as WorkersFile;
    if (Date.now() - Date.parse(saved.at) < FRESH_DAYS * 86_400_000) {
      return console.log(`종사자수: ${saved.year}년 자료를 ${saved.at.slice(0, 10)}에 받아 두었어요`);
    }
  }

  const tables = await get<KosisTable[]>('statisticsSearch.do', {
    method: 'getList', apiKey: key, searchNm: '시군구 사업체수 종사자수', orgId: '101', resultCount: '50',
  });
  const table = chooseTable(tables);
  if (args.list || !table) {
    for (const t of tables) console.log(`${t.TBL_ID}\t${t.TBL_NM}\t${t.STAT_NM ?? ''}\t${t.END_PRD_DE ?? ''}`);
  }
  if (!table) throw new Error('시군구별 종사자수 표를 찾지 못했어요');
  console.log(`종사자수 표: ${table.TBL_ID} ${table.TBL_NM}`);

  const meta = await get<KosisMeta[]>('statisticsData.do', {
    method: 'getMeta', type: 'ITM', apiKey: key, orgId: '101', tblId: table.TBL_ID,
  });
  const params = pickParams(meta);
  if (args.list) {
    const objs = [...new Set(meta.map((m) => `${m.OBJ_ID} ${m.OBJ_NM}`))];
    console.log('표 구성:', objs.join(' | '));
    console.log('고른 조건:', JSON.stringify(params));
  }

  const rows = await get<KosisRow[]>('Param/statisticsParameterData.do', {
    method: 'getList', apiKey: key, orgId: '101', tblId: table.TBL_ID, prdSe: 'Y', newEstPrdCnt: '1', ...params,
  });
  const { year, bySido } = workersBySigungu(rows);
  const count = Object.values(bySido).reduce((n, m) => n + Object.keys(m).length, 0);
  if (count < 50) throw new Error(`시군구가 ${count}곳뿐이라 저장하지 않아요. 첫 줄: ${JSON.stringify(rows[0])}`);
  const out: WorkersFile = { year, tblId: table.TBL_ID, tblNm: table.TBL_NM, at: new Date().toISOString(), bySido };
  writeFileSync(file, JSON.stringify(out));
  console.log(`종사자수: ${year}년 시군구 ${count}곳 (서울 동대문구 ${bySido['서울']?.['동대문구'] ?? '없음'})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
