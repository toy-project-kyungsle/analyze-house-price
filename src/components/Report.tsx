// 단지 하나를 연 화면: 단지 정보 → 평형 → 경고 → 차트 → 시점 카드 → 수익률 표

import { useEffect, useMemo, useRef, useState } from 'react';
import { getApt } from '../api';
import { areaInfo, complexRatio } from '../lib/area';
import { analyze, busiestType, PICK_RADIUS, pointAt } from '../lib/logic';
import { ymLabel } from '../lib/month';
import type { Complex, ComplexSummary, DataIndex, YM } from '../lib/types';
import { formatHash, navigate, type Route } from '../route';
import { toast } from '../toast';
import { AreaPicker } from './AreaPicker';
import { Icon, Marker } from './Icon';
import { MethodNote } from './MethodNote';
import { PointCards } from './PointCards';
import { PriceChart } from './PriceChart';
import { ReturnsCard } from './ReturnsCard';
import { Warnings } from './Warnings';

type Picking = 'peak' | 'trough' | null;
const PICK_NAME = { peak: '전고점', trough: '전저점' } as const;

export function Report({ route, index }: { route: Route; index: DataIndex | null }) {
  const [loaded, setLoaded] = useState<{ key: string; complex?: Complex; error?: boolean } | null>(null);

  useEffect(() => {
    let alive = true;
    getApt(route.key).then(
      (complex) => alive && setLoaded({ key: route.key, complex }),
      () => alive && setLoaded({ key: route.key, error: true }),
    );
    window.scrollTo({ top: 0 });
    return () => {
      alive = false;
    };
  }, [route.key]);

  if (loaded?.key === route.key && loaded.error) {
    return (
      <div className="state">
        <p className="state-title">단지 정보를 불러오지 못했어요</p>
        <p className="state-text">주소가 바뀌었거나 잠시 연결이 끊겼을 수 있어요.</p>
        <a className="btn" href="#/">
          처음으로
        </a>
      </div>
    );
  }
  if (loaded?.key !== route.key || !loaded.complex) return <ReportSkeleton />;
  return <ReportBody complex={loaded.complex} route={route} index={index} />;
}

function ReportSkeleton() {
  return (
    <div className="report-skeleton" aria-busy="true" aria-label="불러오는 중">
      <div className="sk sk-title" />
      <div className="sk sk-chips" />
      <div className="sk sk-chart" />
      <div className="sk-row">
        <div className="sk sk-card" />
        <div className="sk sk-card" />
        <div className="sk sk-card" />
      </div>
    </div>
  );
}

/** 이름에서 (고층)·(저층) 같은 괄호와 띄어쓰기를 뺀 것 */
const baseName = (name: string) => name.replace(/\(.*?\)/g, '').replace(/\s+/g, '');

/**
 * 같은 동·같은 준공연도에 괄호를 뺀 이름이 같은 단지. 실거래가 데이터에서 고층/저층 등으로 갈라져 있다.
 * 가격대가 달라 합치지 않고 서로 오갈 수 있게만 한다.
 */
function siblingsOf(complex: Complex, index: DataIndex | null): ComplexSummary[] {
  if (!index) return [];
  const b = baseName(complex.name);
  return index.complexes.filter(
    (c) => c.key !== complex.key && c.sigungu === complex.sigungu && c.dong === complex.dong && c.year === complex.year && baseName(c.name) === b,
  );
}

function ReportBody({ complex, route, index }: { complex: Complex; route: Route; index: DataIndex | null }) {
  const type = complex.types.find((t) => String(t.area) === route.area) ?? busiestType(complex.types)!;
  const picks = useMemo(() => ({ peak: route.peak, trough: route.trough }), [route.peak, route.trough]);
  const nowYm = index?.updatedAt.replace(/-/g, '').slice(0, 6);
  const analysis = useMemo(() => analyze(type, { picks, nowYm }), [type, picks, nowYm]);
  const info = areaInfo(type.area, type.supply, complexRatio(complex.types));
  const siblings = useMemo(() => siblingsOf(complex, index), [complex, index]);
  const tiny = complex.types.every((t) => t.area < 30);

  const [picking, setPicking] = useState<Picking>(null);
  const [hoverYm, setHoverYm] = useState<YM | null>(null);
  const chartRef = useRef<HTMLElement>(null);

  useEffect(() => {
    document.title = `${complex.name} ${info.label} · 아파트 수익률 계산기`;
    return () => {
      document.title = '아파트 수익률 계산기';
    };
  }, [complex.name, info.label]);

  useEffect(() => {
    if (!picking) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPicking(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picking]);

  const update = (patch: Partial<Route>) => navigate({ ...route, ...patch }, { replace: true });

  function startPick(kind: 'peak' | 'trough') {
    setHoverYm(null);
    setPicking((p) => (p === kind ? null : kind));
    chartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function onPick(kind: 'peak' | 'trough', ym: YM) {
    if (!pointAt(type.S, type.J, ym, PICK_RADIUS)) {
      toast(`${ymLabel(ym)} 앞뒤 ${PICK_RADIUS}개월 안에 매매 거래가 없어요`);
      return;
    }
    setPicking(null);
    update({ [kind]: ym });
    toast(`${PICK_NAME[kind]}을 바꿨어요 · ${ymLabel(ym)}`);
  }

  function copyLink() {
    navigator.clipboard?.writeText(location.href).then(
      () => toast('링크를 복사했어요'),
      () => toast('복사하지 못했어요. 주소창의 링크를 써 주세요'),
    );
  }

  const region = [complex.sido, complex.sigungu, complex.dong].join(' ');
  const hasPicks = Boolean(route.peak || route.trough);

  return (
    <div className="report">
      <header className="complex-head">
        <div className="complex-id">
          <p className="complex-region">
            <Icon name="pin" />
            {region}
          </p>
          <h1 className="complex-name">{complex.name}</h1>
          <p className="complex-meta">
            {complex.jibun && <span>{complex.jibun}번지</span>}
            {complex.year && <span>{complex.year}년 준공</span>}
            <span>평형 {complex.types.length}개</span>
          </p>
          {siblings.length > 0 && (
            <p className="complex-siblings">
              <span>같은 단지의 다른 이름</span>
              {siblings.map((c) => (
                <a key={c.key} className="chip chip--sm" href={formatHash({ key: c.key })}>
                  {c.name}
                </a>
              ))}
            </p>
          )}
        </div>
        <button className="btn btn-ghost btn-sm" type="button" onClick={copyLink}>
          <Icon name="link" />
          링크 복사
        </button>
      </header>

      <AreaPicker
        types={complex.types}
        selected={type}
        onSelect={(t) => {
          setPicking(null);
          update({ area: String(t.area), peak: undefined, trough: undefined });
        }}
      />

      <Warnings warnings={analysis.warnings} onPick={startPick} tiny={tiny} />

      <section ref={chartRef} className={`card chart-card${picking ? ' is-picking' : ''}`} aria-labelledby="chart-title">
        <div className="card-head">
          <div>
            <h2 className="card-title" id="chart-title">
              월평균 실거래가
            </h2>
            <div className="legend" aria-hidden="true">
              <span className="lg">
                <i className="lg-line" />
                매매
              </span>
              <span className="lg">
                <i className="lg-line lg-line--dash" />
                전세
              </span>
              {(['peak', 'trough', 'current'] as const).map((k) => (
                <span key={k} className="lg">
                  <Marker kind={k} />
                  {k === 'current' ? '현재' : PICK_NAME[k]}
                </span>
              ))}
            </div>
          </div>
          <div className="pick-tools">
            {(['peak', 'trough'] as const).map((k) => (
              <button
                key={k}
                type="button"
                className={`btn btn-sm${picking === k ? ' is-active' : ''}`}
                aria-pressed={picking === k}
                onClick={() => startPick(k)}
              >
                <Marker kind={k} />
                {picking === k ? '고르는 중' : `${PICK_NAME[k]} 고르기`}
              </button>
            ))}
            {hasPicks && (
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => {
                  setPicking(null);
                  update({ peak: undefined, trough: undefined });
                  toast('자동으로 찾은 시점으로 되돌렸어요');
                }}
              >
                <Icon name="undo" />
                자동으로
              </button>
            )}
          </div>
        </div>
        {picking && (
          <div className="pick-hint" role="status">
            <span>
              차트에서 <b className={`t-${picking}`}>{PICK_NAME[picking]}</b>으로 쓸 달을 누르세요
              {hoverYm && <span className="pick-hover"> · {ymLabel(hoverYm)}</span>}
            </span>
            <button type="button" className="link-btn" onClick={() => setPicking(null)}>
              취소 <kbd>Esc</kbd>
            </button>
          </div>
        )}
        <div className="chart-wrap">
          <PriceChart type={type} analysis={analysis} picking={picking} onPick={onPick} onHoverMonth={setHoverYm} />
        </div>
      </section>

      <PointCards analysis={analysis} picks={picks} />

      <ReturnsCard
        analysis={analysis}
        baseKey={`${complex.key}|${type.area}|${route.peak ?? ''}|${route.trough ?? ''}`}
        title={`${complex.name} · ${info.label} (전용 ${type.area}㎡)`}
        fileName={`${complex.name}_${info.label}`}
        updatedAt={index?.updatedAt}
      />

      <MethodNote />
    </div>
  );
}
