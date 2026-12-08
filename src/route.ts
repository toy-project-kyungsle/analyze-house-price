// 주소의 해시에 화면 상태를 담는다: #/apt/<단지키>?area=84.97&peak=202110&trough=202301
// 링크만 공유해도 같은 화면이 열리고, 뒤로 가기로 검색 화면에 돌아올 수 있다.

import { useMemo, useSyncExternalStore } from 'react';
import { isYm } from './lib/month';
import type { YM } from './lib/types';

export interface Route {
  key: string;
  area?: string;
  peak?: YM;
  trough?: YM;
}

export function parseHash(hash: string): Route | null {
  const m = hash.match(/^#\/apt\/([^?]+)(?:\?(.*))?$/);
  if (!m) return null;
  const q = new URLSearchParams(m[2] ?? '');
  const ym = (k: string) => {
    const v = q.get(k);
    return isYm(v) ? v : undefined;
  };
  return { key: decodeURIComponent(m[1]), area: q.get('area') ?? undefined, peak: ym('peak'), trough: ym('trough') };
}

export function formatHash(route: Route | null): string {
  if (!route) return '#/';
  const q = new URLSearchParams();
  if (route.area) q.set('area', route.area);
  if (route.peak) q.set('peak', route.peak);
  if (route.trough) q.set('trough', route.trough);
  const qs = q.toString();
  return `#/apt/${encodeURIComponent(route.key)}${qs ? `?${qs}` : ''}`;
}

/** replace면 기록을 남기지 않는다(평형·시점 변경). 단지 이동은 기록을 남겨 뒤로 가기가 되게 한다. */
export function navigate(route: Route | null, { replace = false } = {}) {
  const hash = formatHash(route);
  if (hash === location.hash) return;
  if (replace) {
    history.replaceState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    location.hash = hash;
  }
}

function subscribe(cb: () => void) {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
}

export function useRoute(): Route | null {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  return useMemo(() => parseHash(hash), [hash]);
}
