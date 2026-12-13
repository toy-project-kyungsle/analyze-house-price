<!-- 가이드의 등급 기준표. rows는 S·A·B·C 순서의 기준 문구(줄바꿈은 \n). -->
<script setup lang="ts">
defineProps<{ rows: [string, string, string, string] }>();

const GRADES = ['S', 'A', 'B', 'C'] as const;
</script>

<template>
  <table class="grades">
    <thead>
      <tr>
        <th v-for="g in GRADES" :key="g" :class="`g-${g.toLowerCase()}`">{{ g }}등급</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td v-for="(r, i) in rows" :key="i">{{ r }}</td>
      </tr>
    </tbody>
  </table>
</template>

<style scoped>
.grades {
  width: 100%;
  margin-top: 10px;
  border-collapse: separate;
  border-spacing: 4px;
  table-layout: fixed;
  font-size: 12px;
  text-align: center;
}

th {
  padding: 4px;
  border-radius: 6px;
  color: #fff;
}

td {
  padding: 6px 4px;
  border-radius: 6px;
  background: var(--paper);
  white-space: pre-line;
  line-height: 1.4;
}

.g-s {
  background: var(--grade-s);
}

.g-a {
  background: var(--grade-a);
}

.g-b {
  background: var(--grade-b);
}

.g-c {
  background: var(--grade-c);
}
</style>
