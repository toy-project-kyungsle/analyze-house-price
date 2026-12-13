<!--
  월평균 매매가(실선)·전세가(점선)와 전고점·전저점·현재 표시.
  picking이 있으면 가리킨 달을 칠하고, 누른 달을 pick으로 알린다.
-->
<script setup lang="ts">
import {
  CategoryScale, Chart, Filler, LinearScale, LineController, LineElement, PointElement, Tooltip,
  type ChartData, type ChartEvent, type ChartOptions, type Plugin, type PointStyle,
} from 'chart.js';
import { eok } from '#shared/format';
import { avgOf, type Analysis, type PointKind } from '#shared/market';
import { monthRange } from '#shared/month';
import type { AptType, YM } from '#shared/types';

Chart.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Filler);

type Picking = 'peak' | 'trough' | null;

const props = defineProps<{ type: AptType; analysis: Analysis; picking: Picking }>();
const emit = defineEmits<{ pick: [kind: 'peak' | 'trough', ym: YM] }>();

const FIRST: YM = '202101';
const MARKERS: { kind: PointKind; label: string; style: PointStyle; rotation: number }[] = [
  { kind: 'peak', label: '전고점', style: 'triangle', rotation: 0 },
  { kind: 'trough', label: '전저점', style: 'triangle', rotation: 180 },
  { kind: 'current', label: '현재', style: 'rectRot', rotation: 0 },
];

const canvas = ref<HTMLCanvasElement>();
let chart: Chart<'line', (number | null)[], string> | null = null;
/** 가리키고 있는 달의 인덱스. 차트를 다시 그릴 때만 쓰여서 반응형으로 두지 않는다 */
let hover = -1;
let months: YM[] = [];

function colors() {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string) => cs.getPropertyValue(name).trim();
  return {
    sale: v('--chart-sale'), saleFill: v('--chart-sale-fill'), jeonse: v('--chart-jeonse'),
    grid: v('--line'), text: v('--text-3'), text2: v('--text-2'), paper: v('--paper'), band: v('--pick-band'),
    peak: v('--peak'), trough: v('--trough'), current: v('--current'),
  };
}

function lastMonth(type: AptType): YM {
  let max = FIRST;
  for (const k of [...Object.keys(type.S), ...Object.keys(type.J)]) if (k > max) max = k;
  return max;
}

const yTick = (v: number | string) => {
  const e = Number(v) / 10000;
  return `${Number.isInteger(e) ? e : e.toFixed(1)}억`;
};

// 가리키는 달에 세로선. 고르는 중에는 그 달 칸을 칠한다.
const crosshair: Plugin<'line'> = {
  id: 'crosshair',
  afterDatasetsDraw(c) {
    if (hover < 0) return;
    const col = colors();
    const { ctx, chartArea, scales } = c;
    if (!scales.x) return;
    const x = scales.x.getPixelForValue(hover);
    ctx.save();
    if (props.picking) {
      const w = Math.max(6, (chartArea.right - chartArea.left) / months.length);
      ctx.fillStyle = col.band;
      ctx.fillRect(x - w / 2, chartArea.top, w, chartArea.bottom - chartArea.top);
    }
    ctx.strokeStyle = col.text;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, chartArea.top);
    ctx.lineTo(x, chartArea.bottom);
    ctx.stroke();
    ctx.restore();
  },
};

function indexAt(c: Chart, e: ChartEvent) {
  const a = c.chartArea;
  if (e.x == null || e.y == null || e.x < a.left || e.x > a.right || e.y < a.top || e.y > a.bottom) return -1;
  const i = Math.round(c.scales.x?.getValueForPixel(e.x) ?? -1);
  if (i < 0) return -1;
  return Math.min(Math.max(i, 0), months.length - 1);
}

function buildData(): ChartData<'line', (number | null)[], string> {
  const c = colors();
  const { type, analysis } = props;
  months = monthRange(FIRST, lastMonth(type));
  return {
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
        fill: 'start',
        backgroundColor: (ctx) => {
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
      },
      ...MARKERS.map((m) => {
        const p = analysis[m.kind];
        const data: (number | null)[] = months.map(() => null);
        const i = p ? months.indexOf(p.sale.ym) : -1;
        if (p && i >= 0) data[i] = p.sale.avg;
        return {
          label: m.label,
          data,
          showLine: false,
          pointStyle: m.style,
          rotation: m.rotation,
          pointRadius: 8,
          pointHoverRadius: 9,
          pointBackgroundColor: c[m.kind],
          pointBorderColor: c.paper,
          pointBorderWidth: 2,
          order: -1,
        };
      }),
    ],
  };
}

function buildOptions(): ChartOptions<'line'> {
  const c = colors();
  const count = (dataset: number, i: number) => {
    const series = dataset === 0 ? props.type.S : props.type.J;
    const ym = months[i];
    return ym ? (series[ym]?.[1] ?? 0) : 0;
  };
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 400 },
    interaction: { mode: 'index', intersect: false },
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
        backgroundColor: c.paper,
        titleColor: c.text2,
        borderColor: c.grid,
        borderWidth: 1,
        padding: 12,
        cornerRadius: 12,
        displayColors: false,
        caretSize: 0,
        bodyFont: { size: 13, weight: 600 },
        footerColor: c.text,
        filter: (item) => item.datasetIndex < 2,
        callbacks: {
          title: (items) => {
            const ym = items[0] && months[items[0].dataIndex];
            return ym ? `${ym.slice(0, 4)}년 ${Number(ym.slice(4))}월` : '';
          },
          // 거래 없는 달은 선만 이어 그린 것이라 값을 보여 주지 않는다
          label: (item) => {
            const n = count(item.datasetIndex, item.dataIndex);
            return n ? `${item.dataset.label} ${eok(item.raw as number)} · ${n}건` : '';
          },
          labelTextColor: (item) => (item.datasetIndex === 1 ? c.jeonse : c.sale),
          footer: () => (props.picking ? `눌러서 ${props.picking === 'peak' ? '전고점' : '전저점'}으로 쓰기` : ''),
        },
      },
    },
    onHover(e, _els, c) {
      const i = indexAt(c, e);
      if (i === hover) return;
      hover = i;
      c.draw();
    },
    onClick(e, _els, c) {
      const i = indexAt(c, e);
      const ym = months[i];
      if (props.picking && ym) emit('pick', props.picking, ym);
    },
  };
}

function render() {
  if (chart) {
    // 새로 만들지 않고 바꿔 끼워야 평형·시점을 바꿀 때 선이 이어서 움직인다
    chart.data = buildData();
    chart.options = buildOptions();
    chart.update();
  } else if (canvas.value) {
    chart = new Chart(canvas.value, { type: 'line', data: buildData(), options: buildOptions(), plugins: [crosshair] });
  }
}

const dark = matchMedia('(prefers-color-scheme: dark)');
onMounted(() => {
  render();
  dark.addEventListener('change', render);
});
onBeforeUnmount(() => {
  dark.removeEventListener('change', render);
  chart?.destroy();
  chart = null;
});
watch(() => [props.type, props.analysis], render);
watch(
  () => props.picking,
  () => chart?.draw(),
);

function onLeave() {
  hover = -1;
  chart?.draw();
}
</script>

<template>
  <div class="chart" :class="{ 'is-picking': picking }">
    <canvas ref="canvas" role="img" aria-label="2021년부터 월평균 매매가와 전세가 추이" @mouseleave="onLeave" />
  </div>
  <div class="legend" aria-hidden="true">
    <span><i class="line" />매매</span>
    <span><i class="line line--dash" />전세</span>
    <span><ReportMarker kind="peak" />전고점</span>
    <span><ReportMarker kind="trough" />전저점</span>
    <span><ReportMarker kind="current" />현재</span>
  </div>
</template>

<style scoped>
.chart {
  position: relative;
  height: 300px;
}

.chart.is-picking {
  cursor: crosshair;
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  color: var(--text-2);
  font-size: 12px;
}

.legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.line {
  width: 16px;
  border-top: 2px solid var(--chart-sale);
}

.line--dash {
  border-top: 2px dashed var(--chart-jeonse);
}

@media print {
  .chart {
    height: 240px;
  }
}
</style>
