// 임시: 표 구성 보기
import { envValue } from './cli';
const key = envValue('KOSIS_API_KEY')!;
const tblId = process.argv[2]!;
const url = `https://kosis.kr/openapi/statisticsData.do?${new URLSearchParams({ method: 'getMeta', type: 'ITM', apiKey: key, orgId: process.argv[3] ?? '101', tblId, format: 'json', jsonVD: 'Y' })}`;
const meta = JSON.parse(await (await fetch(url)).text()) as Record<string, string>[];
const byObj = new Map<string, Record<string, string>[]>();
for (const m of meta) byObj.set(`${m.OBJ_ID} ${m.OBJ_NM}`, [...(byObj.get(`${m.OBJ_ID} ${m.OBJ_NM}`) ?? []), m]);
for (const [k, v] of byObj) console.log(k, v.length, v.slice(0, 12).map((m) => `${m.ITM_ID}:${m.ITM_NM}`).join(' | '));
const seoul = meta.filter((m) => /동대문|수원|장안/.test(m.ITM_NM)).map((m) => `${m.OBJ_ID} ${m.ITM_ID}:${m.ITM_NM} up=${m.UP_ITM_ID}`);
console.log(seoul.join('\n'));
