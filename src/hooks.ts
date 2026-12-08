import { useSyncExternalStore } from 'react';

const darkQuery = typeof window !== 'undefined' ? matchMedia('(prefers-color-scheme: dark)') : null;

export function useDarkMode(): boolean {
  return useSyncExternalStore(
    (cb) => {
      darkQuery?.addEventListener('change', cb);
      return () => darkQuery?.removeEventListener('change', cb);
    },
    () => darkQuery?.matches ?? false,
  );
}

/** localStorage는 막혀 있을 수 있어서(사파리 사생활 보호 등) 실패해도 조용히 넘어간다 */
export const storage = {
  get<T>(key: string, fallback: T): T {
    try {
      const v = localStorage.getItem(key);
      return v == null ? fallback : (JSON.parse(v) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // 저장 못 해도 화면은 돈다
    }
  },
};
