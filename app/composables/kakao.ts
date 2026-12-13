// 카카오맵 JavaScript SDK. 키가 있을 때만 한 번 불러오고, 쓰는 기능만 타입으로 적어 둔다.
// 키(NUXT_PUBLIC_KAKAO_JS_KEY)는 브라우저에 그대로 나가는 키라 카카오 콘솔에서 도메인으로 묶어 둔다.

import type { KakaoPlace } from '#shared/report/nearby';

export interface KakaoLatLng {
  getLat(): number;
  getLng(): number;
}

type Status = 'OK' | 'ZERO_RESULT' | 'ERROR';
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
      keywordSearch(keyword: string, callback: (result: KakaoPlace[], status: string) => void, options?: SearchOptions): void;
      categorySearch(code: string, callback: (result: KakaoPlace[], status: string) => void, options: SearchOptions): void;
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
