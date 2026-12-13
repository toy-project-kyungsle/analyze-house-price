// 단지 위치와 주변 시설을 카카오맵으로 찾는다.
//   1. 지번 주소로 좌표를 찾고, 안 되면 '동 + 단지명'으로 아파트를 검색한다
//   2. 그 좌표에서 1km 안 백화점·대형마트, 가장 가까운 중학교를 찾는다
// 키가 없으면 아무것도 하지 않는다(status 'off'). 보고서는 그래도 손으로 채울 수 있다.

import {
  departmentStores, ENVIRONMENT_RADIUS_M, marts, nearestMiddleSchool, type KakaoPlace, type NearbyPlace,
} from '#shared/report/nearby';
import type { Complex } from '#shared/types';
import { kakaoKey, loadKakao, searchPromise, type KakaoMaps } from './kakao';

export interface Coord {
  lat: number;
  lng: number;
}

export interface NearbyFound {
  departmentStores: NearbyPlace[];
  marts: NearbyPlace[];
  school: NearbyPlace | null;
}

export type NearbyState =
  | { status: 'off' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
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
    searchPromise<KakaoPlace>(maps, (done) => places.keywordSearch('백화점', done, near)),
    searchPromise<KakaoPlace>(maps, (done) => places.categorySearch('MT1', done, near)),
    // 중학교가 1km 밖일 수도 있어 반경을 넓혀 가장 가까운 곳을 찾는다
    searchPromise<KakaoPlace>(maps, (done) =>
      places.categorySearch('SC4', done, { location, radius: 3000, sort: maps.services.SortBy.DISTANCE }),
    ),
  ]);
  return { departmentStores: departmentStores(stores), marts: marts(bigMarts), school: nearestMiddleSchool(schools) };
}

export function useNearby(complex: Complex): Readonly<Ref<NearbyState>> {
  const key = kakaoKey();
  const state = ref<NearbyState>(key ? { status: 'loading' } : { status: 'off' });

  onMounted(async () => {
    if (!key) return;
    try {
      const maps = await loadKakao(key);
      const center = await locate(maps, complex);
      if (!center) return void (state.value = { status: 'error', message: '카카오맵에서 단지 위치를 찾지 못했어요' });
      state.value = { status: 'ready', maps: markRaw(maps), center, found: await findAround(maps, center) };
    } catch (e) {
      state.value = { status: 'error', message: (e as Error).message };
    }
  });

  return readonly(state) as Readonly<Ref<NearbyState>>;
}
