// 단지 검색 콤보박스. 2자 이상 입력하면 300ms 뒤 검색하고 ↑↓·Enter·Esc로 고른다.
// 비어 있을 때 포커스하면 최근 본 단지를 보여준다. '/' 키로 어디서든 포커스할 수 있다.

import { useEffect, useId, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { searchApt } from '../api';
import { storage } from '../hooks';
import { isChoseong, MIN_QUERY } from '../lib/search';
import type { ComplexSummary } from '../lib/types';
import { navigate } from '../route';
import { Icon } from './Icon';

export type RecentItem = Pick<ComplexSummary, 'key' | 'name' | 'sigungu' | 'dong'> & Partial<ComplexSummary>;

const RECENT_KEY = 'recent-complexes';

export function loadRecent(): RecentItem[] {
  return storage.get<RecentItem[]>(RECENT_KEY, []);
}

function pushRecent(c: RecentItem) {
  const item = { key: c.key, name: c.name, sigungu: c.sigungu, dong: c.dong };
  storage.set(RECENT_KEY, [item, ...loadRecent().filter((r) => r.key !== c.key)].slice(0, 6));
}

export function openComplex(c: RecentItem) {
  pushRecent(c);
  navigate({ key: c.key });
}

type Result =
  | { kind: 'recent'; items: RecentItem[] }
  | { kind: 'results'; items: RecentItem[]; total: number; query: string }
  | { kind: 'short' | 'empty'; query: string; items: [] };

export interface SearchHandle {
  fill(q: string): void;
}

function Highlight({ text, query }: { text: string; query: string }) {
  const tokens = query.split(/\s+/).filter((t) => t && !isChoseong(t));
  if (!tokens.length) return <>{text}</>;
  const re = new RegExp(`(${tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
  return <>{text.split(re).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))}</>;
}

export function SearchBox({ size = 'md', ref }: { size?: 'md' | 'lg'; ref?: Ref<SearchHandle> }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<Result>({ kind: 'recent', items: [] });
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  useImperativeHandle(ref, () => ({
    fill(text) {
      setQ(text);
      setOpen(true);
      inputRef.current?.focus();
    },
  }));

  useEffect(() => {
    if (!open) return;
    const query = q.trim();
    if (!query) {
      setResult({ kind: 'recent', items: loadRecent() });
      return;
    }
    if (query.replace(/\s/g, '').length < MIN_QUERY) {
      setResult({ kind: 'short', query, items: [] });
      return;
    }
    let alive = true;
    const timer = setTimeout(async () => {
      const r = await searchApt(query);
      if (alive) setResult(r.items.length ? { kind: 'results', ...r, query } : { kind: 'empty', query, items: [] });
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [q, open]);

  useEffect(() => setActive(0), [result]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  // 바깥을 누르면 닫고, '/'를 누르면 검색창으로
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !t.isContentEditable) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  function choose(item: RecentItem | undefined) {
    if (!item) return;
    setQ('');
    setOpen(false);
    inputRef.current?.blur();
    openComplex(item);
  }

  async function onEnter() {
    const query = q.trim();
    // 디바운스가 끝나기 전에 Enter를 누르면 바로 검색해서 첫 결과로 간다
    if (result.kind === 'results' && result.query === query) return choose(result.items[active]);
    if (query.replace(/\s/g, '').length < MIN_QUERY) return choose(result.kind === 'recent' ? result.items[active] : undefined);
    const r = await searchApt(query);
    choose(r.items[0]);
  }

  const items = result.items;
  const showPop = open && (items.length > 0 || result.kind !== 'recent');

  return (
    <div ref={rootRef} className={`search search--${size}${showPop ? ' is-open' : ''}`}>
      <div className="search-box">
        <Icon name="search" />
        <input
          ref={inputRef}
          className="search-input"
          type="text"
          role="combobox"
          aria-expanded={showPop}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showPop && items.length ? `${listId}-${active}` : undefined}
          aria-label="단지 검색"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          placeholder={size === 'lg' ? '단지명이나 동 이름을 입력하세요' : '다른 단지 검색'}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'ArrowDown' && items.length) {
              e.preventDefault();
              setActive((a) => (a + 1) % items.length);
            } else if (e.key === 'ArrowUp' && items.length) {
              e.preventDefault();
              setActive((a) => (a - 1 + items.length) % items.length);
            } else if (e.key === 'Enter') {
              e.preventDefault();
              onEnter();
            } else if (e.key === 'Escape') {
              if (showPop) setOpen(false);
              else inputRef.current?.blur();
            }
          }}
        />
        {q ? (
          <button
            className="search-clear"
            type="button"
            aria-label="지우기"
            onClick={() => {
              setQ('');
              inputRef.current?.focus();
            }}
          >
            <Icon name="close" />
          </button>
        ) : (
          <kbd className="search-kbd" aria-hidden="true">/</kbd>
        )}
      </div>

      {showPop && (
        <div className="search-pop">
          {result.kind === 'recent' && <p className="search-caption">최근 본 단지</p>}
          {items.length > 0 && (
            <ul ref={listRef} className="search-list" id={listId} role="listbox" aria-label="검색 결과" onMouseDown={(e) => e.preventDefault()}>
              {items.map((c, i) => (
                <li
                  key={c.key}
                  id={`${listId}-${i}`}
                  data-i={i}
                  className="opt"
                  role="option"
                  aria-selected={i === active}
                  onMouseMove={() => i !== active && setActive(i)}
                  onClick={() => choose(c)}
                >
                  {result.kind === 'recent' && <Icon name="clock" className="opt-icon" />}
                  <span className="opt-main">
                    <span className="opt-name">
                      <Highlight text={c.name} query={result.kind === 'results' ? result.query : ''} />
                    </span>
                    <span className="opt-region">{[c.sido, c.sigungu, c.dong, c.jibun].filter(Boolean).join(' ')}</span>
                  </span>
                  {c.year && <span className="opt-year">{c.year}년</span>}
                  {c.areas && (
                    <span className="opt-areas">
                      {c.areas.map((a) => (
                        <span key={a}>{Math.round(a)}㎡</span>
                      ))}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {result.kind === 'results' && result.total > items.length && (
            <p className="search-foot">
              {result.total}개 중 {items.length}개만 보여요. 동 이름을 함께 입력해 좁혀 보세요.
            </p>
          )}
          {result.kind === 'short' && <p className="search-foot">두 글자 이상 입력해 주세요</p>}
          {result.kind === 'empty' && (
            <p className="search-foot">
              <b>‘{result.query}’</b>에 맞는 단지가 없어요.
              <br />
              단지명 일부나 동 이름, 초성(ㅅㅂㅅ)으로도 찾을 수 있어요.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
