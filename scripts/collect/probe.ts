// 단지 하나에서 업무지구까지 카카오 대중교통 길찾기 응답을 그대로 보여 준다. 앱에서 보는 시간과 다를 때 원인을 찾으려고 쓴다.
//
//   KAKAO_REST_KEY=... npm run transit:probe -- 41281-114 [41135-20 ...]
//
// 카카오 REST 키는 GitHub Secret에만 있어서 보통은 Actions의 'Transit probe'로 돌린다. 단지 하나에 7건(주소 1 + 역 3 + 길찾기 3)을 쓴다.
// 수집기와 같은 순서로 찾는다: 지번 주소 → 안 되면 '시군구 동 단지명' 키워드.

import { join } from 'node:path';
import { ROOT } from './cli';
import { regionOf } from './regions';
import { DataDir } from './store';

const HOST = 'https://dapi.kakao.com';
const DESTINATIONS = { gangnam: '강남역 2호선', yeouido: '여의도역 5호선', cityHall: '시청역 1호선' } as const;

async function main() {
  const key = process.env.KAKAO_REST_KEY?.trim();
  const seqs = process.argv.slice(2).filter((a) => /^\d{5}-\d+$/.test(a));
  if (!key || !seqs.length) {
    console.error('KAKAO_REST_KEY와 단지 번호(예: 41281-114)가 필요해요');
    process.exit(1);
  }
  const get = async (path: string, params: Record<string, string>) => {
    const res = await fetch(`${HOST}${path}?${new URLSearchParams(params)}`, { headers: { Authorization: `KakaoAK ${key}` } });
    const body = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status} ${path}: ${body.slice(0, 300)}`);
    return JSON.parse(body);
  };
  const locate = async (query: string, keyword = false) => {
    const body = await get(keyword ? '/v2/local/search/keyword.json' : '/v2/local/search/address.json', { query, size: '1' });
    const d = body.documents?.[0];
    return d ? { x: String(d.x), y: String(d.y), name: String(d.place_name ?? d.address_name ?? query) } : null;
  };

  const targets = Object.fromEntries(
    await Promise.all(Object.entries(DESTINATIONS).map(async ([k, q]) => [k, await locate(q, true)] as const)),
  );
  const dataDir = new DataDir(join(ROOT, 'data'));

  for (const seq of seqs) {
    const code = seq.split('-')[0]!;
    const meta = dataDir.loadRegion(code).complexes[seq];
    if (!meta) {
      console.log(`\n## ${seq}: 수집 데이터에 없는 단지예요`);
      continue;
    }
    const r = regionOf(code);
    const address = meta.jibun ? `${r.sido} ${r.sigungu} ${meta.umdNm} ${meta.jibun}` : null;
    const home = (address && (await locate(address))) ?? (await locate(`${r.sigungu} ${meta.umdNm} ${meta.name}`, true));
    console.log(`\n## ${seq} ${meta.name} (${address ?? '지번 없음'}) → 좌표 ${home ? `${home.y},${home.x}` : '못 찾음'}`);
    if (!home) continue;

    for (const [k, to] of Object.entries(targets)) {
      if (!to) continue;
      const body = await get('/v2/routing/publictraffic', { start_x: home.x, start_y: home.y, end_x: to.x, end_y: to.y });
      const routes: Record<string, unknown>[] = body.routes ?? [];
      console.log(`\n### → ${k} (${to.name}) status=${body.status} 경로 ${routes.length}개`);
      routes.forEach((route, i) => {
        const p = (route.properties ?? {}) as Record<string, unknown>;
        const min = typeof p.totalTime === 'number' ? Math.round(p.totalTime / 60) : '?';
        console.log(`- [${i}] ${min}분 · ${JSON.stringify(p).slice(0, 400)}`);
      });
      // 응답 모양을 알려고 첫 경로는 통째로(길면 자른다)
      if (routes[0]) console.log(`  첫 경로 원문: ${JSON.stringify(routes[0]).slice(0, 3000)}`);
    }
  }
}

main().catch((e) => {
  console.error(`실패: ${(e as Error).message}`);
  process.exit(1);
});
