// 시군구별 종사자수를 KOSIS에서 받아 scripts/collect/workers.json에 둔다. 보고서 '직장' 칸의 기본값.
//
//   npm run workers            받는다(키는 .env의 KOSIS_API_KEY)
//   npm run workers -- --list  표 구성과 고른 조건도 보여 준다
//
// 출처: 고용노동부 '사업체노동실태현황'(통계청 전국사업체조사를 가공). 통계청 표는 2020년부터 시도까지만 있어
// 시군구 값이 있는 이 표를 쓴다. 공공행정 사업체는 빠져 있어 교재 값보다 조금 작을 수 있다.
// 서울·인천은 구까지, 경기는 시까지 있다(수원시 장안구 → 수원시 값).
//
// KOSIS는 해외 접속(GitHub Actions)을 막아서 국내 PC에서 돌리고, 결과 파일을 저장소에 커밋한다.
// 1년에 한 번 나오는 자료라 새 연도가 나왔을 때만 다시 돌리면 된다.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { envValue, parseArgs, ROOT } from './cli';
import { pickParams, workersBySigungu, type KosisMeta, type KosisRow } from './kosis';

const HOST = 'https://kosis.kr/openapi';
/** 저장소에 커밋하는 결과 파일 */
export const WORKERS_FILE = join(ROOT, 'scripts', 'collect', 'workers.json');

const TABLES = [
  { orgId: '118', tblId: 'DT_118N_SAUPM75' }, // 시군구별(8개시): 서울·인천
  { orgId: '118', tblId: 'DT_118N_SAUPM78' }, // 시군구별(9개도): 경기
];

export interface WorkersFile {
  /** 기준 연도 '2024' */
  year: string;
  source: string;
  at: string;
  /** '서울' → '동대문구' → 종사자수 */
  bySido: Record<string, Record<string, number>>;
}

async function get<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = `${HOST}/${path}?${new URLSearchParams({ ...params, format: 'json', jsonVD: 'Y' })}`;
  const text = await (await fetch(url)).text();
  // 오류도 200으로 온다
  const body = JSON.parse(text);
  if (!Array.isArray(body)) throw new Error(`KOSIS ${path}: ${text.slice(0, 200)}`);
  return body as T;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const key = envValue('KOSIS_API_KEY');
  if (!key) throw new Error('KOSIS_API_KEY가 없어요. .env에 넣어 주세요');

  const bySido: WorkersFile['bySido'] = {};
  let year = '';
  for (const t of TABLES) {
    const meta = await get<KosisMeta[]>('statisticsData.do', {
      method: 'getMeta', type: 'ITM', apiKey: key, orgId: t.orgId, tblId: t.tblId,
    });
    const params = pickParams(meta);
    if (args.list) console.log(t.tblId, JSON.stringify(params));
    const rows = await get<KosisRow[]>('Param/statisticsParameterData.do', {
      method: 'getList', apiKey: key, orgId: t.orgId, tblId: t.tblId, prdSe: 'Y', newEstPrdCnt: '1', ...params,
    });
    const got = workersBySigungu(rows);
    year ||= got.year;
    for (const [sido, m] of Object.entries(got.bySido)) Object.assign((bySido[sido] ??= {}), m);
  }

  const count = Object.values(bySido).reduce((n, m) => n + Object.keys(m).length, 0);
  if (count < 50) throw new Error(`시군구가 ${count}곳뿐이라 저장하지 않아요: ${JSON.stringify(bySido).slice(0, 300)}`);
  const out: WorkersFile = {
    year,
    source: `고용노동부 사업체노동실태현황 ${year}년`,
    at: new Date().toISOString(),
    bySido,
  };
  writeFileSync(WORKERS_FILE, JSON.stringify(out, null, 1));
  const sizes = Object.entries(bySido).map(([s, m]) => `${s} ${Object.keys(m).length}`).join(' · ');
  console.log(
    `종사자수: ${year}년 ${sizes} (서울 동대문구 ${bySido['서울']?.['동대문구'] ?? '없음'}, 경기 수원시 ${bySido['경기']?.['수원시'] ?? '없음'})`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
