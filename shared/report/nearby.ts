// 카카오 장소 검색 결과를 보고서 칸에 맞게 거른다. 검색 자체(SDK 호출)는 화면 쪽 composable이 하고,
// 여기서는 받은 목록만 다룬다. 그래야 카카오 없이도 규칙을 테스트할 수 있다.

/** 카카오 장소 검색 결과 중 쓰는 칸만 */
export interface KakaoPlace {
  place_name: string;
  /** '가정,생활 > 백화점 > 롯데백화점' */
  category_name: string;
  /** 검색 중심에서 거리(m). 중심 좌표를 넘겨 검색했을 때만 온다 */
  distance?: string;
  place_url?: string;
  /** 경도 */
  x: string;
  /** 위도 */
  y: string;
}

export interface NearbyPlace {
  name: string;
  /** m */
  distance: number;
  url?: string;
  lat: number;
  lng: number;
}

/** 가이드의 환경 기준: 단지 반경 1km */
export const ENVIRONMENT_RADIUS_M = 1000;

const levels = (p: KakaoPlace) => p.category_name.split('>').map((s) => s.trim());

function toNearby(p: KakaoPlace): NearbyPlace {
  return { name: p.place_name, distance: Number(p.distance ?? NaN), url: p.place_url, lat: Number(p.y), lng: Number(p.x) };
}

/** 반경 안의 것만, 가까운 순으로, 이름이 같으면 하나만 */
function nearestUnique(places: KakaoPlace[], radius: number): NearbyPlace[] {
  const seen = new Set<string>();
  return places
    .map(toNearby)
    .filter((p) => Number.isFinite(p.distance) && p.distance <= radius)
    .sort((a, b) => a.distance - b.distance)
    .filter((p) => !seen.has(p.name) && seen.add(p.name));
}

// 백화점 안 매장·주차장도 백화점 분류로 잡히곤 해서 이름으로 한 번 더 거른다
const NOT_STORE = /주차장|주차|정문|후문|입구|매표|고객센터|ATM|식당가|푸드|카페/;

/**
 * 분류 둘째 칸이 '백화점'인 곳. 예: '가정,생활 > 백화점 > 롯데백화점', '가정,생활 > 백화점 > AK플라자'.
 * 이름에 '백화점'이 들어간 동네 가게('○○그릇백화점')는 분류가 달라 빠진다.
 */
export function departmentStores(places: KakaoPlace[], radius = ENVIRONMENT_RADIUS_M): NearbyPlace[] {
  return nearestUnique(
    places.filter((p) => levels(p)[1] === '백화점' && !NOT_STORE.test(p.place_name)),
    radius,
  );
}

/** 반경과 상관없이 가장 가까운 백화점. 1km 안에 없을 때 '얼마나 먼지' 알려 주려고 쓴다 */
export function nearestDepartmentStore(places: KakaoPlace[]): NearbyPlace | null {
  return departmentStores(places, Infinity)[0] ?? null;
}

/** '대형마트' 분류. 동네 마트·슈퍼마켓은 분류가 달라 빠진다 */
export function marts(places: KakaoPlace[], radius = ENVIRONMENT_RADIUS_M): NearbyPlace[] {
  return nearestUnique(
    places.filter((p) => levels(p).includes('대형마트') && !NOT_STORE.test(p.place_name)),
    radius,
  );
}

/** 가장 가까운 중학교. 학교 분류 검색 결과에는 초·고등학교도 섞여 있다 */
export function nearestMiddleSchool(places: KakaoPlace[]): NearbyPlace | null {
  return nearestUnique(
    places.filter((p) => /중학교$/.test(p.place_name)),
    Infinity,
  )[0] ?? null;
}

/** 보고서 칸에 넣을 글. 찾은 곳이 없으면 '없음'(splitNames가 세지 않는 말) */
export function namesText(places: NearbyPlace[]): string {
  return places.length ? places.map((p) => p.name).join(', ') : '없음';
}

/** 820 → '820m', 1200 → '1.2km' */
export function distanceLabel(m: number): string {
  return m < 1000 ? `${Math.round(m)}m` : `${(m / 1000).toFixed(1)}km`;
}

/** 업무지구 역. 좌표는 카카오 장소 검색 값(시청역은 2호선 쪽) */
export const DESTINATIONS = [
  { key: 'gangnam', name: '강남역', lat: 37.498086, lng: 127.028001 },
  { key: 'yeouido', name: '여의도역', lat: 37.521775, lng: 126.924398 },
  { key: 'cityHall', name: '시청역', lat: 37.563682, lng: 126.975598 },
] as const;

interface RoutePoint {
  name: string;
  lat: number;
  lng: number;
}

/** 링크는 '이름,위도,경도'로 나누므로 이름의 쉼표·빗금은 빈칸으로 바꾼다 */
const point = (p: RoutePoint) => `${encodeURIComponent(p.name.replace(/[,/]/g, ' ').trim())},${p.lat},${p.lng}`;

/**
 * 카카오맵 대중교통 길찾기 링크. 출발지(단지) 좌표가 있으면 출발·도착이 다 채워진 결과가 열리고,
 * 아직 모르면 도착지만 채워 연다(출발지는 카카오맵에서 고른다)
 */
export function transitRouteUrl(to: RoutePoint, from?: RoutePoint | null): string {
  return from
    ? `https://map.kakao.com/link/by/traffic/${point(from)}/${point(to)}`
    : `https://map.kakao.com/link/to/${point(to)}`;
}
