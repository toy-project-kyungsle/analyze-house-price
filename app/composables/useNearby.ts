// 단지 위치와 주변 시설을 카카오맵으로 찾는다.
//   1. 지번 주소로 좌표를 찾고, 안 되면 '동 + 단지명'으로 아파트를 검색한다
//   2. 그 좌표에서 1km 안 백화점·대형마트, 가장 가까운 중학교를 찾는다
// 키가 없으면 아무것도 하지 않는다(status 'off'). 보고서는 그래도 손으로 채울 수 있다.
//
// 카카오 호출을 아끼려고:
//   - 찾은 결과는 단지마다 30일 동안 브라우저에 저장해 두고, 다시 열면 검색하지 않는다
//   - 브라우저 한 곳에서 너무 자주 열면 잠시 지도를 띄우지 않는다(kakaoGuard)

import {
  departmentStores, ENVIRONMENT_RADIUS_M, marts, nearestDepartmentStore, nearestMiddleSchool, type KakaoPlace, type NearbyPlace,
} from '#shared/report/nearby';
import type { Complex } from '#shared/types';
import { waitLabel } from '#shared/ratelimit';
import { kakaoKey, loadKakao, searchPages, searchPromise, type KakaoMaps } from './kakao';
import { takeKakaoUse } from './kakaoGuard';
import { storage } from './storage';

export interface Coord {
  lat: number;
  lng: number;
}

export interface NearbyFound {
  departmentStores: NearbyPlace[];
  /** 1km 안에 백화점이 없을 때 안내용. 2km 안에서 가장 가까운 곳 */
  nearestDepartmentStore: NearbyPlace | null;
  marts: NearbyPlace[];
  school: NearbyPlace | null;
}

export type NearbyState =
  | { status: 'off' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'limited'; message: string }
  | { status: 'ready'; maps: KakaoMaps; center: Coord; found: NearbyFound };

async function locate(maps: KakaoMaps, complex: Complex): Promise<Coord | null> {
  if (complex.jibun) {
    const address = `${complex.sido} ${complex.sigungu} ${complex.dong} ${complex.jibun}`;
    const geocoder = new maps.services.Geocoder();
    const [hit] = await searchPromise<{ x: string; y: string }>(maps, (done) => geocoder.addressSearch(address, done));
    if (hit) return { lat: Number(hit.y), lng: Number(hit.x) };
  }
  const places = new maps.services.Places();
  const results = await searchPromise<KakaoPlace>(maps, (done) =>
    places.keywordSearch(`${complex.sigungu} ${complex.dong} ${complex.name}`, done),
  );
  const apt = results.find((p) => p.category_name.includes('아파트')) ?? results[0];
  return apt ? { lat: Number(apt.y), lng: Number(apt.x) } : null;
}

async function findAround(maps: KakaoMaps, center: Coord): Promise<NearbyFound> {
  const places = new maps.services.Places();
  const location = new maps.LatLng(center.lat, center.lng);
  const near = { location, radius: ENVIRONMENT_RADIUS_M, sort: maps.services.SortBy.DISTANCE };
  const [stores, bigMarts, schools] = await Promise.all([
    // 가까운 순으로 찾으면 '○○그릇백화점' 같은 가게가 앞을 다 채워서(동대문 일대는 45곳이 넘는다),
    // 진짜 백화점이 앞에 오는 정확도순으로 찾고 거리는 아래에서 거른다.
    // 1km 밖 가장 가까운 백화점도 알려 주려고 2km까지 찾고, 칸에는 1km 안만 넣는다
    searchPages(maps, (done) =>
      places.keywordSearch('백화점', done, { location, radius: 2000, sort: maps.services.SortBy.ACCURACY }),
    ),
    searchPages(maps, (done) => places.categorySearch('MT1', done, near)),
    // 중학교가 1km 밖일 수도 있어 반경을 넓혀 가장 가까운 곳을 찾는다
    searchPromise<KakaoPlace>(maps, (done) =>
      places.categorySearch('SC4', done, { location, radius: 3000, sort: maps.services.SortBy.DISTANCE }),
    ),
  ]);
  return {
    departmentStores: departmentStores(stores),
    nearestDepartmentStore: nearestDepartmentStore(stores),
    marts: marts(bigMarts),
    school: nearestMiddleSchool(schools),
  };
}

const CACHE_DAYS = 30;
// 찾는 방법이 바뀌면 버전을 올려 예전에 저장한 결과를 버린다
const cacheKey = (aptKey: string) => `nearby:v4:${aptKey}`;

interface Cached {
  at: number;
  center: Coord;
  found: NearbyFound;
}

function readCache(aptKey: string): Cached | null {
  const c = storage.get(cacheKey(aptKey)) as Partial<Cached> | null;
  const fresh = c && typeof c.at === 'number' && Date.now() - c.at < CACHE_DAYS * 86_400_000;
  return fresh && c.center && c.found ? (c as Cached) : null;
}

export function useNearby(complex: Complex): Readonly<Ref<NearbyState>> {
  const key = kakaoKey();
  const state = ref<NearbyState>(key ? { status: 'loading' } : { status: 'off' });

  onMounted(async () => {
    if (!key) return;
    const wait = takeKakaoUse();
    if (wait !== null) {
      state.value = {
        status: 'limited',
        message: `카카오맵을 짧은 시간에 너무 많이 불러서 잠시 쉬어요. ${waitLabel(wait)} 뒤에 다시 열어 주세요`,
      };
      return;
    }
    try {
      const maps = await loadKakao(key);
      const cached = readCache(complex.key);
      if (cached) return void (state.value = { status: 'ready', maps: markRaw(maps), ...cached });
      const center = await locate(maps, complex);
      if (!center) return void (state.value = { status: 'error', message: '카카오맵에서 단지 위치를 찾지 못했어요' });
      const found = await findAround(maps, center);
      storage.set(cacheKey(complex.key), { at: Date.now(), center, found } satisfies Cached);
      state.value = { status: 'ready', maps: markRaw(maps), center, found };
    } catch (e) {
      state.value = { status: 'error', message: (e as Error).message };
    }
  });

  return readonly(state) as Readonly<Ref<NearbyState>>;
}
