// localStorage는 막혀 있을 수 있다(사파리 사생활 보호 등). 실패해도 화면은 돌게 조용히 넘어간다.

export const storage = {
  get(key: string): unknown {
    try {
      const v = localStorage.getItem(key);
      return v == null ? null : JSON.parse(v);
    } catch {
      return null;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // 저장 못 해도 지금 화면에서는 계속 쓸 수 있다
    }
  },
  remove(key: string) {
    try {
      localStorage.removeItem(key);
    } catch {
      // 위와 같다
    }
  },
};
