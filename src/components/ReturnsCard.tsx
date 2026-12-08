// 수익률 표. "투자"(전세 끼고 매수)와 "내집마련"(대출 받아 매수) 두 탭.
// 금액 칸은 만원 단위로 직접 고칠 수 있고, 고치는 즉시 다시 계산한다.

import { useRef, useState, type ReactNode } from 'react';
import { storage } from '../hooks';
import { eok, manwon, parseAmount, pct, ratio, signed } from '../lib/format';
import {
  DEFAULT_LOAN_LIMIT, DEFAULT_LTV, homeReturn, investReturn, round100, type Analysis,
} from '../lib/logic';
import { ymLabel } from '../lib/month';
import type { YM } from '../lib/types';
import { toast } from '../toast';
import { Icon, Marker } from './Icon';

type Tab = 'invest' | 'home';
type Scenario = 'peak' | 'trough';
interface Loan {
  ltv: number;
  limit: number;
}

const SCENARIOS: { key: Scenario; name: string }[] = [
  { key: 'peak', name: '전고점' },
  { key: 'trough', name: '전저점' },
];

const TABS: { key: Tab; label: string; desc: string }[] = [
  { key: 'invest', label: '투자', desc: '전세를 끼고 샀다면 · 투자금 = 매수가 − 전세가' },
  { key: 'home', label: '내집마련', desc: '대출받아 들어가 살았다면 · 자기자본 = 매수가 − 대출' },
];

const tone = (n: number) => (n > 0 ? 'up' : n < 0 ? 'down' : '');

/** 만원 단위 금액 입력. 포커스하면 전체 선택, Enter로 확정, Esc로 되돌린다. "8억 4500"도 받는다. */
function AmountInput({
  value, onChange, label, edited = false, placeholder = false,
}: { value: number; onChange(v: number): void; label: string; edited?: boolean; placeholder?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const start = useRef(value);
  return (
    <span className={`amt${edited ? ' is-edited' : ''}${placeholder && draft === null ? ' is-placeholder' : ''}`}>
      <input
        aria-label={`${label} (만원)`}
        inputMode="decimal"
        autoComplete="off"
        value={draft ?? manwon(value)}
        onFocus={(e) => {
          start.current = value;
          setDraft(manwon(value));
          const el = e.currentTarget;
          requestAnimationFrame(() => el.select());
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          const n = parseAmount(e.target.value);
          if (n !== null && n >= 0) onChange(n);
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            onChange(start.current);
            e.currentTarget.blur();
          }
        }}
      />
      <span className="amt-unit">만</span>
    </span>
  );
}

function Row({ label, hint, children, strong }: { label: string; hint?: ReactNode; children: ReactNode; strong?: boolean }) {
  return (
    <tr className={strong ? 'is-strong' : undefined}>
      <th scope="row">
        {label}
        {hint && <small>{hint}</small>}
      </th>
      {children}
    </tr>
  );
}

interface Props {
  analysis: Analysis;
  /** 이 값이 바뀌면(단지·평형·시점 변경) 고친 값을 버린다 */
  baseKey: string;
  title: string;
  /** 저장할 이미지 파일 이름 앞부분 */
  fileName: string;
  updatedAt?: string;
}

export function ReturnsCard({ analysis, baseKey, title, fileName, updatedAt }: Props) {
  const [tab, setTabState] = useState<Tab>(() => storage.get<Tab>('returns-tab', 'invest'));
  const [loan, setLoanState] = useState<Loan>(() => storage.get<Loan>('loan', { ltv: DEFAULT_LTV, limit: DEFAULT_LOAN_LIMIT }));
  const [edits, setEdits] = useState<{ baseKey: string; values: Record<string, number> }>({ baseKey, values: {} });
  const [saving, setSaving] = useState(false);
  const cardRef = useRef<HTMLElement>(null);

  const values = edits.baseKey === baseKey ? edits.values : {};
  const hasEdits = Object.keys(values).length > 0;

  const setTab = (t: Tab) => {
    setTabState(t);
    storage.set('returns-tab', t);
  };
  const setLoan = (patch: Partial<Loan>) => {
    const next = { ...loan, ...patch };
    setLoanState(next);
    storage.set('loan', next);
  };
  /** 기본값과 같아지면 고친 값에서 뺀다 */
  const setValue = (key: string, v: number, base: number) =>
    setEdits((prev) => {
      const next = { ...(prev.baseKey === baseKey ? prev.values : {}) };
      if (v === base) delete next[key];
      else next[key] = v;
      return { baseKey, values: next };
    });

  async function saveImage() {
    const el = cardRef.current;
    if (!el) return;
    setSaving(true);
    try {
      const { default: html2canvas } = await import('html2canvas');
      const surface = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim();
      const canvas = await html2canvas(el, {
        scale: 2,
        backgroundColor: surface,
        onclone(doc) {
          const card = doc.querySelector('[data-capture]');
          card?.classList.add('is-capturing');
          // html2canvas는 input 안 글자를 어긋나게 그려서 글자로 바꿔 둔다
          card?.querySelectorAll('input').forEach((input) => {
            const span = doc.createElement('span');
            span.className = 'amt-static';
            span.textContent = input.value;
            input.replaceWith(span);
          });
        },
      });
      const a = document.createElement('a');
      a.download = `${fileName}_${tab === 'invest' ? '투자' : '내집마련'}_수익률.png`.replace(/\s+/g, '');
      a.href = canvas.toDataURL('image/png');
      a.click();
      toast('이미지를 저장했어요');
    } catch {
      toast('이미지를 만들지 못했어요');
    } finally {
      setSaving(false);
    }
  }

  const current = analysis.current;
  const head = (
    <div className="card-head">
      <div>
        <h3 className="card-title" id="returns-title">
          그때 샀다면
        </h3>
        <p className="card-sub">{title}</p>
      </div>
      <div className="seg" role="tablist" aria-label="계산 방식">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className="seg-btn" onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
    </div>
  );

  if (!current) {
    return (
      <section className="card returns" aria-labelledby="returns-title">
        {head}
        <p className="returns-empty">매매 거래가 없어 수익률을 계산할 수 없어요.</p>
      </section>
    );
  }

  const baseCurrent = round100(current.sale.avg);
  const cur = values.current ?? baseCurrent;

  const cols = SCENARIOS.map(({ key, name }) => {
    const p = analysis[key];
    if (!p) return { key, name, ok: false as const };
    const baseBuy = round100(p.sale.avg);
    const baseJeonse = p.jeonse ? round100(p.jeonse.avg) : 0;
    const buy = values[`${key}.buy`] ?? baseBuy;
    const jeonse = values[`${key}.jeonse`] ?? baseJeonse;
    // KB시세는 처음엔 실거래 평균으로 채운 임시값이다
    const kb = values[`${key}.kb`] ?? baseBuy;
    return {
      key, name, ok: true as const, ym: p.sale.ym as YM, baseBuy, baseJeonse, buy, jeonse, kb,
      kbEdited: values[`${key}.kb`] != null,
      invest: investReturn({ buy, jeonse, current: cur }),
      home: homeReturn({ buy, kb, current: cur, ltv: loan.ltv, limit: loan.limit }),
    };
  });

  type Col = Extract<(typeof cols)[number], { ok: true }>;
  const cells = (render: (c: Col) => ReactNode) =>
    cols.map((c) => <td key={c.key}>{c.ok ? render(c) : <span className="muted">–</span>}</td>);
  const amount = (c: Col, field: 'buy' | 'jeonse' | 'kb', label: string, base: number, extra?: ReactNode, placeholder?: boolean) => (
    <div className="cell">
      <AmountInput
        label={`${c.name} ${label}`}
        value={c[field]}
        edited={values[`${c.key}.${field}`] != null}
        placeholder={placeholder}
        onChange={(v) => setValue(`${c.key}.${field}`, v, base)}
      />
      <span className="cell-sub">{extra ?? eok(c[field])}</span>
    </div>
  );
  const money = (n: number, sub?: ReactNode) => (
    <div className="cell">
      <span className="cell-main">{eok(n)}</span>
      {sub && <span className="cell-sub">{sub}</span>}
    </div>
  );
  const result = (c: Col) => (tab === 'invest' ? c.invest : c.home);

  // 현재 매매가는 두 칸이 같은 값을 쓴다. 어느 쪽을 고쳐도 둘 다 바뀐다.
  const currentRow = (
    <Row label="현재 매매가" hint={`${ymLabel(current.sale.ym)} 실거래 평균`}>
      {cells((c) => (
        <div className="cell">
          <AmountInput
            label={`${c.name} 매수 기준 현재 매매가`}
            value={cur}
            edited={values.current != null}
            onChange={(v) => setValue('current', v, baseCurrent)}
          />
          <span className="cell-sub">{eok(cur)}</span>
        </div>
      ))}
    </Row>
  );

  return (
    <section ref={cardRef} className="card returns" aria-labelledby="returns-title" data-capture>
      {head}
      <p className="returns-desc">{TABS.find((t) => t.key === tab)?.desc}</p>

      <div className="verdicts">
        {cols.map((c) =>
          c.ok ? (
            <div key={c.key} className={`verdict verdict--${tone(result(c).profit)}`}>
              <p className="verdict-when">
                <Marker kind={c.key} />
                {c.name} {ymLabel(c.ym)}에 샀다면
              </p>
              <p className="verdict-rate">{pct(result(c).rate)}</p>
              <p className="verdict-sub">
                <span>순수익 {signed(result(c).profit)}</span>
                <span>
                  {tab === 'invest' ? '투자금' : '자기자본'} {eok(tab === 'invest' ? c.invest.invest : c.home.equity)}
                </span>
              </p>
            </div>
          ) : (
            <div key={c.key} className="verdict is-empty">
              <p className="verdict-when">
                <Marker kind={c.key} />
                {c.name}
              </p>
              <p className="verdict-sub">이 구간에 매매 거래가 없어요</p>
            </div>
          ),
        )}
      </div>

      {tab === 'home' && (
        <div className="loan-settings">
          <label className="field">
            <span>LTV</span>
            <span className="amt">
              <input
                inputMode="numeric"
                aria-label="LTV (%)"
                value={Math.round(loan.ltv * 100)}
                onChange={(e) => {
                  const n = Number(e.target.value.replace(/\D/g, ''));
                  if (Number.isFinite(n)) setLoan({ ltv: Math.min(n, 100) / 100 });
                }}
                onFocus={(e) => e.currentTarget.select()}
              />
              <span className="amt-unit">%</span>
            </span>
          </label>
          <label className="field">
            <span>대출 한도</span>
            <AmountInput label="대출 한도" value={loan.limit} edited={loan.limit !== DEFAULT_LOAN_LIMIT} onChange={(v) => setLoan({ limit: v })} />
          </label>
          {(loan.ltv !== DEFAULT_LTV || loan.limit !== DEFAULT_LOAN_LIMIT) && (
            <button type="button" className="link-btn" onClick={() => setLoan({ ltv: DEFAULT_LTV, limit: DEFAULT_LOAN_LIMIT })}>
              기본값(70% · 6억)
            </button>
          )}
        </div>
      )}

      <div className="table-wrap">
        <table className="rtable">
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">항목</span>
              </th>
              {cols.map((c) => (
                <th key={c.key} scope="col">
                  <Marker kind={c.key} />
                  {c.name} 매수
                  {c.ok && <small>{ymLabel(c.ym)}</small>}
                </th>
              ))}
            </tr>
          </thead>
          {tab === 'invest' ? (
            <tbody>
              <Row label="매수가">{cells((c) => amount(c, 'buy', '매수가', c.baseBuy))}</Row>
              <Row label="전세가">{cells((c) => amount(c, 'jeonse', '전세가', c.baseJeonse, `전세가율 ${ratio(c.invest.jeonseRatio)}`))}</Row>
              <Row label="투자금" hint="매수가 − 전세가">
                {cells((c) => money(c.invest.invest))}
              </Row>
              {currentRow}
              <Row label="순수익" hint="현재 − 매수가">
                {cells((c) => <span className={`cell-main ${tone(c.invest.profit)}`}>{signed(c.invest.profit)}</span>)}
              </Row>
              <Row label="수익률" hint="순수익 ÷ 투자금" strong>
                {cells((c) => <span className={`rate ${tone(c.invest.profit)}`}>{pct(c.invest.rate)}</span>)}
              </Row>
            </tbody>
          ) : (
            <tbody>
              <Row label="매수가">{cells((c) => amount(c, 'buy', '매수가', c.baseBuy))}</Row>
              <Row label="KB시세" hint="KB부동산 일반평균가">
                {cells((c) => amount(c, 'kb', 'KB시세', c.baseBuy, c.kbEdited ? eok(c.kb) : '실거래 평균으로 채운 임시값', !c.kbEdited))}
              </Row>
              <Row label="대출" hint={`min(KB × ${Math.round(loan.ltv * 100)}%, 한도)`}>
                {cells((c) => money(c.home.loan, c.home.loan >= loan.limit ? '한도까지' : undefined))}
              </Row>
              <Row label="자기자본" hint="매수가 − 대출">
                {cells((c) => money(c.home.equity))}
              </Row>
              {currentRow}
              <Row label="순수익" hint="현재 − 매수가">
                {cells((c) => <span className={`cell-main ${tone(c.home.profit)}`}>{signed(c.home.profit)}</span>)}
              </Row>
              <Row label="수익률" hint="순수익 ÷ 자기자본" strong>
                {cells((c) => <span className={`rate ${tone(c.home.profit)}`}>{pct(c.home.rate)}</span>)}
              </Row>
            </tbody>
          )}
        </table>
      </div>

      <div className="returns-foot">
        <p className="returns-hint">
          <Icon name="pointer" />
          금액을 눌러 고칠 수 있어요. ‘8억 4500’처럼 써도 돼요.
        </p>
        <div className="returns-actions">
          {hasEdits && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdits({ baseKey, values: {} })}>
              <Icon name="undo" />
              되돌리기
            </button>
          )}
          <button type="button" className="btn btn-sm" onClick={saveImage} disabled={saving}>
            <Icon name="download" />
            {saving ? '만드는 중…' : '이미지로 저장'}
          </button>
        </div>
      </div>
      <p className="capture-only capture-foot">
        아파트 수익률 계산기 · 국토교통부 실거래가{updatedAt ? ` · ${updatedAt} 기준` : ''}
      </p>
    </section>
  );
}
