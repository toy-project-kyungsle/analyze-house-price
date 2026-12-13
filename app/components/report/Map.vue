<!-- 단지 위치 지도. 단지에 표시, 반경 1km 원, 그 안에서 찾은 백화점·대형마트를 함께 보여 준다. -->
<script setup lang="ts">
import { ENVIRONMENT_RADIUS_M, type NearbyPlace } from '#shared/report/nearby';
import type { KakaoMaps } from '~/composables/kakao';
import type { Coord } from '~/composables/useNearby';

const props = defineProps<{ maps: KakaoMaps; center: Coord; name: string; places: NearbyPlace[] }>();

const el = ref<HTMLDivElement>();

function label(text: string, strong = false) {
  const span = document.createElement('span');
  span.className = strong ? 'map-label map-label--home' : 'map-label';
  span.textContent = text;
  return span;
}

onMounted(() => {
  if (!el.value) return;
  const { maps } = props;
  const center = new maps.LatLng(props.center.lat, props.center.lng);
  // 6레벨이면 반경 1km 원이 지도 안에 들어온다
  const map = new maps.Map(el.value, { center, level: 6 });
  new maps.Circle({
    center,
    radius: ENVIRONMENT_RADIUS_M,
    strokeWeight: 1.5,
    strokeColor: '#14171c',
    strokeOpacity: 0.5,
    strokeStyle: 'dash',
    fillColor: '#14171c',
    fillOpacity: 0.04,
  }).setMap(map);
  new maps.Marker({ position: center, map, title: props.name });
  new maps.CustomOverlay({ position: center, content: label(props.name, true), yAnchor: 2.6, map });
  for (const p of props.places) {
    new maps.CustomOverlay({ position: new maps.LatLng(p.lat, p.lng), content: label(p.name), yAnchor: 1, map });
  }
});
</script>

<template>
  <div ref="el" class="map" role="img" :aria-label="`${name} 위치와 반경 1km`" />
</template>

<style scoped>
.map {
  height: 280px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  overflow: hidden;
}

/* 지도 위 글자는 SDK가 붙이는 요소라 scoped가 닿지 않는다 */
.map :deep(.map-label) {
  padding: 2px 8px;
  border: 1px solid #cfd4dc;
  border-radius: 999px;
  background: #fff;
  color: #14171c;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.map :deep(.map-label--home) {
  border-color: #14171c;
  background: #14171c;
  color: #fff;
}

@media print {
  .map {
    height: 220px;
  }
}
</style>
