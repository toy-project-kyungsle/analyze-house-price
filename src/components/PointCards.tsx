// 전고점·전저점·현재 카드 세 장

import { eok, pct, ratio } from '../lib/format';
import { round100, type Analysis, type Picks, type PointKind } from '../lib/logic';
import { ymLabel } from '../lib/month';
import { Marker } from './Icon';

const CARDS: { kind: PointKind; name: string }[] = [
  { kind: 'peak', name: '전고점' },
  { kind: 'trough', name: '전저점' },
  { kind: 'current', name: '현재' },
];

function Delta({ label, from, to }: { label: string; from: number | null; to: number }) {
  if (!from) return null;
  const r = (to - from) / from;
  return (
    <span>
      {label} <b className={r > 0 ? 'up' : r < 0 ? 'down' : ''}>{pct(r)}</b>
    </span>
  );
}

export function PointCards({ analysis, picks }: { analysis: Analysis; picks: Picks }) {
  const peakSale = analysis.peak && round100(analysis.peak.sale.avg);
  const troughSale = analysis.trough && round100(analysis.trough.sale.avg);

  return (
    <div className="points">
      {CARDS.map(({ kind, name }) => {
        const p = analysis[kind];
        if (!p) {
          return (
            <article key={kind} className={`point point--${kind} is-empty`}>
              <div className="point-top">
                <Marker kind={kind} />
                <span className="point-name">{name}</span>
              </div>
              <p className="point-empty">이 구간에 매매 거래가 없어요</p>
            </article>
          );
        }
        const sale = round100(p.sale.avg);
        const picked = kind !== 'current' && picks[kind];
        return (
          <article key={kind} className={`point point--${kind}`}>
            <div className="point-top">
              <Marker kind={kind} />
              <span className="point-name">{name}</span>
              <span className="point-ym">{ymLabel(p.sale.ym)}</span>
              {picked && <span className="pill">직접 고름</span>}
            </div>
            <div className="point-price">{eok(sale)}</div>
            <dl className="point-meta">
              <div>
                <dt>전세</dt>
                <dd>{p.jeonse ? eok(round100(p.jeonse.avg)) : '–'}</dd>
              </div>
              <div>
                <dt>전세가율</dt>
                <dd>{p.jeonse ? ratio(p.jeonse.avg / p.sale.avg) : '–'}</dd>
              </div>
              <div>
                <dt>매매</dt>
                <dd>{p.sale.count}건</dd>
              </div>
            </dl>
            {kind === 'current' && (peakSale || troughSale) && (
              <div className="point-delta">
                <Delta label="전고점 대비" from={peakSale} to={sale} />
                <Delta label="전저점 대비" from={troughSale} to={sale} />
              </div>
            )}
            {p.sale.ym !== p.ym && <p className="point-note">{ymLabel(p.ym)}에 거래가 없어 가장 가까운 달 매매가를 썼어요</p>}
            {p.jeonse && p.jeonse.ym !== p.sale.ym && <p className="point-note">전세는 {ymLabel(p.jeonse.ym)} 거래 기준이에요</p>}
            {!p.jeonse && <p className="point-note">앞뒤 6개월 안에 전세 거래가 없어요</p>}
          </article>
        );
      })}
    </div>
  );
}
