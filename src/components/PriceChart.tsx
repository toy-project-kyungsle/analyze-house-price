// 월평균 매매가(실선)·전세가(점선)와 기준 시점 마커.
// 고르기 모드에서는 가리킨 달을 칠하고, 누른 달을 onPick으로 넘긴다.

import {
  CategoryScale, Chart, Filler, LinearScale, LineController, LineElement, PointElement, Tooltip,
  type ChartEvent, type Plugin, type PointStyle,
} from 'chart.js';
import { useEffect, useRef } from 'react';
import { useDarkMode } from '../hooks';
import { eok } from '../lib/format';
import { avgOf, type Analysis, type PointKind } from '../lib/logic';
import { monthRange } from '../lib/month';
import type { AptType, YM } from '../lib/types';

Chart.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Filler);

const FIRST: YM = '202101';
const MARKERS: { kind: PointKind; label: string; style: PointStyle; rotation: number }[] = [
  { kind: 'peak', label: '전고점', style: 'triangle', rotation: 0 },
  { kind: 'trough', label: '전저점', style: 'triangle', rotation: 180 },
  { kind: 'current', label: '현재', style: 'rectRot', rotation: 0 },
];

type Picking = 'peak' | 'trough' | null;

function palette() {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string) => cs.getPropertyValue(name).trim();
  return {
    sale: v('--chart-sale'),
    saleFill: v('--chart-sale-fill'),
    jeonse: v('--chart-jeonse'),
    grid: v('--line'),
    text: v('--text-3'),
    text2: v('--text-2'),
    surface: v('--surface'),
    band: v('--pick-band'),
    peak: v('--peak'),
    trough: v('--trough'),
    current: v('--current'),
  };
}

function lastMonth(type: AptType): YM {
  let max = FIRST;
  for (const k of [...Object.keys(type.S), ...Object.keys(type.J)]) if (k > max) max = k;
  return max;
}

function yTick(v: number | string) {
  const e = Number(v) / 10000;
  return `${Number.isInteger(e) ? e : e.toFixed(1)}억`;
}

// 가리키는 달에 세로선. 고르기 모드에서는 그 달 칸을 칠한다.
function crosshair(live: { current: { hover: number; picking: Picking; months: YM[]; colors: ReturnType<typeof palette> | null } }): Plugin<'line'> {
  return {
    id: 'crosshair',
    afterDatasetsDraw(chart) {
      const { hover, picking, months, colors } = live.current;
      if (hover < 0 || !colors) return;
      const { ctx, chartArea, scales } = chart;
      const x = scales.x.getPixelForValue(hover);
      ctx.save();
      if (picking) {
        const w = Math.max(6, (chartArea.right - chartArea.left) / months.length);
        ctx.fillStyle = colors.band;
        ctx.fillRect(x - w / 2, chartArea.top, w, chartArea.bottom - chartArea.top);
      }
      ctx.strokeStyle = colors.text;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, chartArea.top);
      ctx.lineTo(x, chartArea.bottom);
      ctx.stroke();
      ctx.restore();
    },
  };
}

interface Props {
  type: AptType;
  analysis: Analysis;
  picking: Picking;
  onPick(kind: 'peak' | 'trough', ym: YM): void;
  onHoverMonth(ym: YM | null): void;
}

export function PriceChart({ type, analysis, picking, onPick, onHoverMonth }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart<'line', (number | null)[], string> | null>(null);
  const dark = useDarkMode();

  // 차트 이벤트 핸들러는 처음 만들 때 한 번만 묶이므로 최신 값은 ref로 읽는다
  const live = useRef({
    picking,
    onPick,
    onHoverMonth,
    months: [] as YM[],
    hover: -1,
    counts: [[], []] as number[][],
    colors: null as ReturnType<typeof palette> | null,
  });
  live.current.picking = picking;
  live.current.onPick = onPick;
  live.current.onHoverMonth = onHoverMonth;

  useEffect(
    () => () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    },
    [],
  );

  useEffect(() => {
    const c = palette();
    const L = live.current;
    const months = monthRange(FIRST, lastMonth(type));
    L.months = months;
    L.colors = c;
    L.counts = [months.map((ym) => type.S[ym]?.[1] ?? 0), months.map((ym) => type.J[ym]?.[1] ?? 0)];

    const markerSets = MARKERS.map((m) => {
      const p = analysis[m.kind];
      const data: (number | null)[] = months.map(() => null);
      const i = p ? months.indexOf(p.sale.ym) : -1;
      if (i >= 0 && p) data[i] = p.sale.avg;
      return {
        label: m.label,
        data,
        showLine: false,
        pointStyle: m.style,
        rotation: m.rotation,
        pointRadius: 8,
        pointHoverRadius: 9,
        pointBackgroundColor: c[m.kind],
        pointBorderColor: c.surface,
        pointBorderWidth: 2,
        order: -1,
      };
    });

    const data = {
      labels: months.map((ym) => `${ym.slice(2, 4)}.${ym.slice(4)}`),
      datasets: [
        {
          label: '매매',
          data: months.map((ym) => avgOf(type.S, ym)),
          borderColor: c.sale,
          borderWidth: 2.25,
          tension: 0.3,
          spanGaps: true,
          pointRadius: 0,
          pointHoverRadius: 4,
          pointHoverBackgroundColor: c.sale,
          pointHoverBorderColor: c.surface,
          fill: 'start' as const,
          backgroundColor: (ctx: { chart: Chart }) => {
            const area = ctx.chart.chartArea;
            if (!area) return 'transparent';
            const g = ctx.chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
            g.addColorStop(0, c.saleFill);
            g.addColorStop(1, 'rgba(0,0,0,0)');
            return g;
          },
        },
        {
          label: '전세',
          data: months.map((ym) => avgOf(type.J, ym)),
          borderColor: c.jeonse,
          borderWidth: 1.75,
          borderDash: [5, 4],
          tension: 0.3,
          spanGaps: true,
          pointRadius: 0,
          pointHoverRadius: 3,
          pointHoverBackgroundColor: c.jeonse,
          pointHoverBorderColor: c.surface,
        },
        ...markerSets,
      ],
    };

    const indexAt = (chart: Chart, e: ChartEvent) => {
      const a = chart.chartArea;
      if (e.x == null || e.y == null || e.x < a.left || e.x > a.right || e.y < a.top || e.y > a.bottom) return -1;
      const i = Math.round(chart.scales.x.getValueForPixel(e.x) ?? -1);
      return Math.min(Math.max(i, 0), months.length - 1);
    };

    const options = {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 400 },
      interaction: { mode: 'index' as const, intersect: false },
      layout: { padding: { top: 14, right: 6 } },
      scales: {
        x: {
          grid: { display: false },
          border: { color: c.grid },
          ticks: { color: c.text, autoSkip: true, maxTicksLimit: 7, maxRotation: 0, font: { size: 11 } },
        },
        y: {
          grace: '8%',
          grid: { color: c.grid, drawTicks: false },
          border: { display: false },
          ticks: { color: c.text, callback: yTick, padding: 8, maxTicksLimit: 6, font: { size: 11 } },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: c.surface,
          titleColor: c.text2,
          borderColor: c.grid,
          borderWidth: 1,
          padding: 12,
          cornerRadius: 12,
          displayColors: false,
          titleFont: { size: 12, weight: 500 },
          bodyFont: { size: 13, weight: 600 },
          footerFont: { size: 11, weight: 500 },
          footerColor: c.text,
          caretSize: 0,
          filter: (item: { datasetIndex: number }) => item.datasetIndex < 2,
          callbacks: {
            title: (items: { dataIndex: number }[]) => {
              const ym = months[items[0].dataIndex];
              return `${ym.slice(0, 4)}년 ${Number(ym.slice(4))}월`;
            },
            label: (item: { datasetIndex: number; dataIndex: number; raw: unknown; dataset: { label?: string } }) => {
              const n = live.current.counts[item.datasetIndex][item.dataIndex];
              // 거래 없는 달은 선만 이어 그린 것이라 값을 보여주지 않는다
              return n ? `${item.dataset.label} ${eok(item.raw as number)} · ${n}건` : '';
            },
            labelTextColor: (item: { datasetIndex: number }) => (item.datasetIndex === 1 ? c.jeonse : c.sale),
            footer: () => {
              const p = live.current.picking;
              return p ? `눌러서 ${p === 'peak' ? '전고점' : '전저점'}으로 쓰기` : '';
            },
          },
        },
      },
      onHover(e: ChartEvent, _els: unknown, chart: Chart) {
        const idx = indexAt(chart, e);
        if (live.current.hover === idx) return;
        live.current.hover = idx;
        chart.draw();
        if (live.current.picking) live.current.onHoverMonth(idx >= 0 ? months[idx] : null);
      },
      onClick(e: ChartEvent, _els: unknown, chart: Chart) {
        const p = live.current.picking;
        const idx = indexAt(chart, e);
        if (p && idx >= 0) live.current.onPick(p, months[idx]);
      },
    };

    const chart = chartRef.current;
    if (chart) {
      // 새로 만들지 않고 바꿔 끼워야 평형·시점을 바꿀 때 선이 이어서 움직인다
      chart.data = data;
      chart.options = options;
      chart.update();
    } else if (canvasRef.current) {
      chartRef.current = new Chart(canvasRef.current, { type: 'line', data, options, plugins: [crosshair(live)] });
    }
  }, [type, analysis, dark]);

  // 고르기 모드가 바뀌면 칠한 칸을 다시 그린다
  useEffect(() => {
    chartRef.current?.draw();
  }, [picking]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="2021년부터 월평균 매매가와 전세가 추이"
      onMouseLeave={() => {
        live.current.hover = -1;
        chartRef.current?.draw();
        live.current.onHoverMonth(null);
      }}
    />
  );
}
