import { areaInfo } from '../lib/area';
import { totalCount } from '../lib/logic';
import type { AptType } from '../lib/types';

export function AreaPicker({ types, selected, onSelect }: { types: AptType[]; selected: AptType; onSelect(t: AptType): void }) {
  const sorted = [...types].sort((a, b) => a.area - b.area);
  return (
    <div className="areas" role="radiogroup" aria-label="평형">
      {sorted.map((t) => {
        const info = areaInfo(t.area, t.supply);
        const on = t === selected;
        return (
          <button
            key={t.area}
            type="button"
            role="radio"
            aria-checked={on}
            className={`area${on ? ' is-on' : ''}`}
            onClick={() => onSelect(t)}
            title={info.exact ? '건축물대장 공급면적 기준' : '건축물대장이 없어 전용면적으로 추정한 범위예요'}
          >
            <span className="area-py">
              {info.label}
              {!info.exact && <span className="area-est">추정</span>}
            </span>
            <span className="area-sub">
              전용 {t.area}㎡ · 매매 {totalCount(t.S)}건
            </span>
          </button>
        );
      })}
    </div>
  );
}
