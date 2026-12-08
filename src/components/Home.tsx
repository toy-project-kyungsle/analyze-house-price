import { useRef } from 'react';
import type { DataIndex } from '../lib/types';
import { Icon } from './Icon';
import { loadRecent, openComplex, SearchBox, type SearchHandle } from './SearchBox';

const EXAMPLES = ['답십리', '분당 정자', 'ㄷㄷㄱㄹㅂ'];

const STEPS = [
  ['단지 찾기', '단지명·동 이름·초성으로'],
  ['평형 고르기', '거래가 가장 많은 평형부터'],
  ['시점 확인', '전고점·전저점·현재를 자동으로'],
  ['수익률 계산', '투자 · 내집마련 두 가지로'],
];

/** 전고점 → 전저점 → 현재 흐름을 보여주는 장식용 그림 */
function HeroArt() {
  return (
    <svg className="hero-art" viewBox="0 0 560 200" aria-hidden="true">
      <defs>
        <linearGradient id="hero-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--chart-sale-fill)" />
          <stop offset="1" stopColor="var(--chart-sale-fill)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        className="hero-area"
        d="M8 150 C60 140 110 60 160 46 S250 120 300 158 S420 120 470 104 S530 92 552 88 L552 200 L8 200 Z"
        fill="url(#hero-fill)"
      />
      <path className="hero-jeonse" d="M8 176 C70 170 110 120 160 112 S250 160 300 178 S420 160 470 152 S530 146 552 144" />
      <path className="hero-sale" d="M8 150 C60 140 110 60 160 46 S250 120 300 158 S420 120 470 104 S530 92 552 88" />
      <g className="hero-mk">
        <path className="f-peak" d="M160 34 l9 15 h-18z" />
        <path className="f-trough" d="M300 170 l9 -15 h-18z" />
        <path className="f-current" d="M552 78 l9 10 -9 10 -9 -10z" />
      </g>
      <g className="hero-tag">
        <rect x="128" y="2" width="64" height="24" rx="12" />
        <text x="160" y="18">전고점</text>
        <rect x="268" y="176" width="64" height="24" rx="12" />
        <text x="300" y="192">전저점</text>
        <rect x="500" y="48" width="52" height="24" rx="12" />
        <text x="526" y="64">현재</text>
      </g>
    </svg>
  );
}

export function Home({ index, error }: { index: DataIndex | null; error: boolean }) {
  const searchRef = useRef<SearchHandle>(null);
  const recent = loadRecent().slice(0, 4);

  return (
    <div className="home">
      <section className="home-hero">
        <p className="eyebrow">국토교통부 실거래가로 계산해요</p>
        <h1 className="home-title">
          그때 샀다면,
          <br />
          지금 얼마일까
        </h1>
        <p className="home-lead">
          단지와 평형만 고르면 <b className="t-peak">전고점</b>·<b className="t-trough">전저점</b>·<b className="t-current">현재가</b>를 찾아
          수익률을 계산해요.
        </p>
        <SearchBox size="lg" ref={searchRef} />
        <div className="home-chips">
          {recent.length > 0 ? (
            <>
              <span className="chips-label">최근</span>
              {recent.map((c) => (
                <button key={c.key} type="button" className="chip" onClick={() => openComplex(c)}>
                  <Icon name="clock" />
                  {c.name}
                </button>
              ))}
            </>
          ) : (
            <>
              <span className="chips-label">예시</span>
              {EXAMPLES.map((q) => (
                <button key={q} type="button" className="chip" onClick={() => searchRef.current?.fill(q)}>
                  {q}
                </button>
              ))}
            </>
          )}
        </div>
      </section>

      <HeroArt />

      <ol className="steps">
        {STEPS.map(([title, desc], i) => (
          <li key={title}>
            <span className="step-no">{i + 1}</span>
            <span className="step-title">{title}</span>
            <span className="step-desc">{desc}</span>
          </li>
        ))}
      </ol>

      <p className="home-foot">
        {error
          ? '데이터를 불러오지 못했어요. 새로고침해 주세요.'
          : index && (
              <>
                {index.sample ? '샘플 ' : ''}단지 {index.complexes.length.toLocaleString()}곳 · {index.updatedAt.replace(/-/g, '.')} 업데이트
              </>
            )}
      </p>
    </div>
  );
}
