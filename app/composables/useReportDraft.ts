// 단지 하나의 보고서 입력을 브라우저에 저장한다. 고치는 즉시 저장해서 창을 닫아도 다음 주에 이어 쓸 수 있다.

import { emptyDraft, restoreDraft, type ReportDraft } from '#shared/report/draft';
import { storage } from './storage';

const draftKey = (aptKey: string) => `report:${aptKey}`;
const RECENT_KEY = 'report:recent';
const RECENT_MAX = 8;

export interface RecentReport {
  key: string;
  name: string;
  /** ISO 시각 */
  editedAt: string;
}

export function recentReports(): RecentReport[] {
  const saved = storage.get(RECENT_KEY);
  return Array.isArray(saved) ? saved.filter((r) => r && typeof r.key === 'string' && typeof r.name === 'string') : [];
}

function touchRecent(key: string, name: string) {
  const rest = recentReports().filter((r) => r.key !== key);
  storage.set(RECENT_KEY, [{ key, name, editedAt: new Date().toISOString() }, ...rest].slice(0, RECENT_MAX));
}

function forgetRecent(key: string) {
  storage.set(
    RECENT_KEY,
    recentReports().filter((r) => r.key !== key),
  );
}

/**
 * @param aptKey 단지 키
 * @param name 최근 목록에 보여 줄 단지 이름
 */
/**
 * @param aptKey 단지 키
 * @param name 최근 목록에 보여 줄 단지 이름
 */
export function useReportDraft(aptKey: string, name: string) {
  const draft = ref<ReportDraft>(restoreDraft(storage.get(draftKey(aptKey))));
  const blank = JSON.stringify(emptyDraft());

  // 빈 보고서는 저장하지 않는다. 열어 보기만 한 단지가 최근 목록에 쌓이지 않고, 초기화도 이 규칙 하나로 끝난다.
  watch(
    draft,
    (value) => {
      if (JSON.stringify(value) === blank) {
        storage.remove(draftKey(aptKey));
        forgetRecent(aptKey);
      } else {
        storage.set(draftKey(aptKey), value);
        touchRecent(aptKey, name);
      }
    },
    { deep: true },
  );

  function reset() {
    draft.value = emptyDraft();
  }

  return { draft, reset };
}
