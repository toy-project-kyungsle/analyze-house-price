// 카카오맵 JavaScript SDK. 키가 있을 때만 한 번 불러오고, 쓰는 기능만 타입으로 적어 둔다.
// 키(NUXT_PUBLIC_KAKAO_JS_KEY)는 브라우저에 그대로 나가는 키라 카카오 콘솔에서 도메인으로 묶어 둔다.

import type { KakaoPlace } from '#shared/report/nearby';

export interface KakaoLatLng {
  getLat(): number;
  getLng(): number;
}

type Status = 'OK' | 'ZERO_RESULT' | 'ERROR';
/** 검색 결과 페이지. 한 페이지에 15곳까지 온다 */
export interface KakaoPagination {
  hasNextPage: boolean;
  nextPage(): void;
}
type PlacesCallback = (result: KakaoPlace[], status: string, pagination: KakaoPagination) => void;

interface SearchOptions {
  location: KakaoLatLng;
  radius?: number;
  sort?: string;
}

export interface KakaoMaps {
  load(callback: () => void): void;
  LatLng: new (lat: number, lng: number) => KakaoLatLng;
  Map: new (el: HTMLElement, options: { center: KakaoLatLng; level: number }) => KakaoMapInstance;
  Marker: new (options: { position: KakaoLatLng; map?: KakaoMapInstance; title?: string }) => { setMap(map: KakaoMapInstance | null): void };
  Circle: new (options: {
    center: KakaoLatLng;
    radius: number;
    strokeWeight: number;
    strokeColor: string;
    strokeOpacity: number;
    strokeStyle: string;
    fillColor: string;
    fillOpacity: number;
  }) => { setMap(map: KakaoMapInstance | null): void };
  CustomOverlay: new (options: { position: KakaoLatLng; content: HTMLElement | string; yAnchor?: number; map?: KakaoMapInstance }) => unknown;
  services: {
    Status: Record<Status, string>;
    SortBy: { DISTANCE: string; ACCURACY: string };
    Geocoder: new () => {
      addressSearch(address: string, callback: (result: { x: string; y: string }[], status: string) => void): void;
    };
    Places: new () => {
      keywordSearch(keyword: string, callback: PlacesCallback, options?: SearchOptions): void;
      categorySearch(code: string, callback: PlacesCallback, options: SearchOptions): void;
    };
  };
}

export interface KakaoMapInstance {
  setCenter(latlng: KakaoLatLng): void;
  relayout(): void;
}

declare global {
  interface Window {
    kakao?: { maps: KakaoMaps };
  }
}

let sdk: Promise<KakaoMaps> | null = null;

/** 키가 없으면 null. 카카오 기능은 모두 이걸로 켜고 끈다 */
export function kakaoKey(): string | null {
  const key = useRuntimeConfig().public.kakaoJsKey;
  return typeof key === 'string' && key ? key : null;
}

/** SDK를 한 번만 불러온다. 실패하면 다음에 다시 시도할 수 있게 비운다 */
export function loadKakao(key: string): Promise<KakaoMaps> {
  sdk ??= new Promise<KakaoMaps>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&libraries=services&autoload=false`;
    script.async = true;
    script.onload = () => {
      const maps = window.kakao?.maps;
      if (!maps) return reject(new Error('카카오맵 SDK를 읽지 못했어요'));
      maps.load(() => resolve(maps));
    };
    // 키가 틀렸거나, 이 도메인이 등록되지 않았거나, 앱에서 카카오맵 사용 설정이 꺼져 있으면 403으로 막힌다
    script.onerror = () =>
      reject(new Error('카카오맵을 불러오지 못했어요. 카카오 앱의 키·사이트 도메인·카카오맵 사용 설정을 확인해 주세요'));
    document.head.append(script);
  }).catch((e) => {
    sdk = null;
    throw e;
  });
  return sdk;
}

/** 콜백 방식 검색을 Promise로. 결과가 없으면 빈 배열, 오류면 reject */
export function searchPromise<T>(maps: KakaoMaps, run: (done: (result: T[], status: string) => void) => void): Promise<T[]> {
  const { Status } = maps.services;
  return new Promise((resolve, reject) => {
    run((result, status) => {
      if (status === Status.OK) resolve(result);
      else if (status === Status.ZERO_RESULT) resolve([]);
      else reject(new Error(`카카오 검색 실패 (${status})`));
    });
  });
}

/**
 * 장소 검색을 maxPages 페이지까지 모아 받는다. 가까운 순 첫 페이지(15곳)만 보면
 * '○○그릇백화점' 같은 가게가 자리를 채워 진짜 백화점이 잘릴 수 있어서다. 페이지마다 호출 1번.
 */
export function searchPages(
  maps: KakaoMaps,
  run: (done: PlacesCallback) => void,
  maxPages = 3,
): Promise<KakaoPlace[]> {
  const { Status } = maps.services;
  const all: KakaoPlace[] = [];
  let page = 1;
  return new Promise((resolve, reject) => {
    run((result, status, pagination) => {
      if (status === Status.ZERO_RESULT) return resolve(all);
      if (status !== Status.OK) return reject(new Error(`카카오 검색 실패 (${status})`));
      all.push(...result);
      if (pagination.hasNextPage && page < maxPages) {
        page++;
        pagination.nextPage();
      } else resolve(all);
    });
  });
}
