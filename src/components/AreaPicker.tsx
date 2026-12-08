import { useState } from 'react';
import { areaInfo, complexRatio } from '../lib/area';
import { totalCount } from '../lib/logic';
import type { AptType } from '../lib/types';

/** 매매가 이보다 적은 평형은 "더보기"로 접는다(선택된 평형, 가장 많이 거래된 평형은 항상 보인다) */
const THIN = 3;
const ALWAYS_SHOW = 4;

export function AreaPicker({ types, selected, onSelect }: { types: AptType[]; selected: AptType; onSelect(t: AptType): void }) {
  const [expanded, setExpanded] = useState(false);
  const ratio = complexRatio(types);
  const items = [...types]
    .sort((a, b) => a.area - b.area)
    .map((t) => ({ t, info: areaInfo(t.area, t.supply, ratio), n: totalCount(t.S) }));
  const busiest = items.reduce((a, b) => (b.n > a.n ? b : a), items[0]);
  const canFold = items.length > ALWAYS_SHOW;
  const visible = items.filter((x) => !canFold || expanded || x.n >= THIN || x.t === selected || x === busiest);
  const hidden = items.length - visible.length;
  // 같은 평이 여러 타입이면 전용면적을 같이 크게 보여줘 구분한다
  const dup = new Set(visible.map((x) => x.info.label).filter((l, i, all) => all.indexOf(l) !== i));

  return (
    <div className="areas" role="radiogroup" aria-label="평형">
      {visible.map(({ t, info, n }) => {
        const on = t === selected;
        return (
          <button
            key={t.area}
            type="button"
            role="radio"
            aria-checked={on}
            className={`area${on ? ' is-on' : ''}`}
            onClick={() => onSelect(t)}
            title={info.exact ? '건축물대장 공급면적 기준' : '건축물대장에서 찾지 못해 추정한 평형이에요'}
          >
            <span className="area-py">
              {info.label}
              {dup.has(info.label) && <span className="area-m2">{Math.round(t.area)}㎡</span>}
              {!info.exact && <span className="area-est">추정</span>}
            </span>
            <span className="area-sub">
              전용 {t.area}㎡ · 매매 {n}건
            </span>
          </button>
        );
      })}
      {canFold && (hidden > 0 || expanded) && (
        <button type="button" className="area area--more" onClick={() => setExpanded((v) => !v)}>
          <span className="area-py">{expanded ? '접기' : `+${hidden}`}</span>
          <span className="area-sub">{expanded ? `거래 ${THIN}건 미만 숨기기` : `거래 ${THIN}건 미만 평형`}</span>
        </button>
      )}
    </div>
  );
}
