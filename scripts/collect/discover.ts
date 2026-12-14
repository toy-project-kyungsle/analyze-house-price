// 시군구 코드 찾기. 코드 범위를 훑어 그 달에 거래가 있는 코드만 출력한다.
// 행정구역 개편(일반구 신설 등)으로 코드가 바뀌었는지 확인할 때 쓴다.
//
//   npm run discover -- --from 41110 --to 41830 --ym 202610 --api trade
//
// 코드 하나에 호출 1번. 호출 수는 data/usage.json에 남기지 않으니 예산을 감안해서 쓴다.

import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Budget, Client, pool, type ApiName } from './client';
import { loadKey, parseArgs } from './cli';
import { parseItems, tagValue } from './xml';

const args = parseArgs(process.argv.slice(2));
const from = Number(args.from);
const to = Number(args.to);
const ym = String(args.ym);
const api = (args.api === 'rent' ? 'rent' : 'trade') as ApiName;
if (!from || !to || !/^\d{6}$/.test(ym)) throw new Error('--from 41110 --to 41830 --ym 202610 처럼 써 주세요');

const budget = new Budget(join(mkdtempSync(join(tmpdir(), 'discover-')), 'usage.json'), { trade: 99999, rent: 99999, bld: 0, kaptList: 0, kaptInfo: 0 });
const client = new Client(loadKey(), budget);
const codes = Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
const found: { code: string; total: number; dongs: string[] }[] = [];

await pool(codes, 6, async (code) => {
  const xml = await client.get(api, { LAWD_CD: code, DEAL_YMD: ym, numOfRows: '30', pageNo: '1' });
  const total = Number(tagValue(xml, 'totalCount') ?? 0);
  if (total > 0) found.push({ code, total, dongs: [...new Set(parseItems(xml).map((i) => i.umdNm))].slice(0, 4) });
});

found.sort((a, b) => a.code.localeCompare(b.code));
for (const f of found) console.log(`${f.code}\t${f.total}\t${f.dongs.join(',')}`);
console.error(`${api} ${ym}: 코드 ${codes.length}개 확인, 거래 있는 코드 ${found.length}개 (호출 ${budget.used(api)})`);
