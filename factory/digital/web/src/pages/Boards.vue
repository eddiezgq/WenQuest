<!-- 第 209 轮：从问渠电子的产品包投产的板子——来自设计的测试项目、还有什么待定、连着不合格时起草问题单送回设计。 -->
<template>
  <div class="page">
    <div class="page-title"><h1>{{ t('新板投产') }}</h1>
      <span class="muted">{{ t('这些板子由问渠电子的产品包直接投产：物料、用量、测试限值来自设计，单价、工时、散布是工厂的示例值。') }}</span></div>
    <div v-if="err" class="err" role="alert">{{ err }}</div>
    <div v-if="loaded && !boards.length" class="card">{{ t('还没有从产品包投产的板子。') }}</div>
    <section v-for="b in boards" :key="b.name" class="card">
      <div class="card-head"><h2>{{ b.name }} <small class="muted">{{ t('{rev} 版', { rev: b.rev }) }}</small></h2>
        <span class="tag" :class="{ warn: b.pending.length }">{{ b.pending.length ? t('试产，不能出货') : t('可出货') }}</span>
        <span class="small">{{ t('测过 {n} 块，不合格 {k} 块', { n: b.boards, k: b.bad }) }}</span></div>
      <p v-if="b.simulated" class="small muted">{{ t('测量是仿真值，不是真机数据。') }}</p>
      <p v-if="b.defect_demo" class="small bad">{{ t('这一批用来演示设计错误：限值按需求，实测按有错的板子算。') }}</p>

      <div v-for="d in b.drafts" :key="d.test.code" class="issue">
        <h3>{{ t('连着 {n} 块不合格：{name}', { n: d.consecutive, name: td(d.test.name) }) }}</h3>
        <p>{{ t('最近一块量到 {v} {u}，限值 {r}。', { v: last(d), u: td(d.test.unit), r: lim(d.test) }) }}
          {{ t('先看器件：') }}<b>{{ d.refs.join(sep) || '—' }}</b></p>
        <p class="small muted">{{ t('不像个别板子的问题。先查设计；也可能是整批来料或治具，请人分辨。') }}</p>
        <button class="btn" :disabled="busy" @click="confirm(b, d)">{{ t('确认开单，送回设计') }}</button>
      </div>

      <template v-if="b.issues.length">
        <h3>{{ t('问题单') }}</h3>
        <div class="scroll"><table class="tbl"><thead><tr><th>{{ t('编号') }}</th><th>{{ t('哪一项') }}</th><th>{{ t('谁确认') }}</th><th>{{ t('现在') }}</th><th></th></tr></thead>
          <tbody><tr v-for="i in b.issues" :key="i.id"><td class="mono">{{ b.name }}-{{ i.id }}</td><td>{{ td(i.issue.test.name) }}</td><td>{{ i.by }}</td>
            <td :class="i.state === 'closed' || i.fixed ? 'ok' : 'bad'">{{ state(i) }}</td>
            <td class="acts"><button class="btn sm" @click="save(i, 'json')">{{ t('下载给问渠电子') }}</button>
              <button class="btn sm" @click="save(i, 'md')">{{ t('下载说明') }}</button>
              <button v-if="i.state === 'open'" class="btn sm" :disabled="busy" @click="close(i)">{{ t('关单') }}</button></td></tr></tbody></table></div>
      </template>

      <template v-if="b.pending.length">
        <h3>{{ t('限值待定（{n} 项），定了才能出货', { n: b.pending.length }) }}</h3>
        <ul><li v-for="p in b.pending" :key="p.code">{{ td(p.name) }}</li></ul>
      </template>

      <h3>{{ t('功能测试') }}</h3>
      <p v-if="!b.tests.length" class="small muted">{{ t('还没测过。先接一张订单，让车间做到“功能测试”这一道。') }}</p>
      <div v-else class="scroll"><table class="tbl"><thead><tr><th>{{ t('项目') }}</th><th>{{ t('限值') }}</th><th>{{ t('最近一块') }}</th><th>{{ t('测过') }}</th><th>{{ t('不合格') }}</th></tr></thead>
        <tbody><tr v-for="r in b.tests" :key="r.code"><td>{{ td(r.name) }}</td><td class="mono">{{ lim(r) }} {{ td(r.unit) }}</td>
          <td class="mono">{{ num(r.last) }}</td><td class="mono">{{ r.n }}</td><td class="mono" :class="{ bad: r.fail }">{{ r.fail }}</td></tr></tbody></table></div>

      <details><summary>{{ t('设计里还缺什么（{n} 条）', { n: b.gaps.length }) }}</summary><ul><li v-for="(g, k) in b.gaps" :key="k">{{ td(g) }}</li></ul></details>
    </section>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { get, post } from '../lib/api';
import { t, td } from '../lib/i18n';

const boards = ref([]);
const err = ref('');
const loaded = ref(false);
const busy = ref(false);
const sep = ', ';
function num(v) { return typeof v === 'number' ? +v.toPrecision(5) : v; }
function lim(x) { return x.lo === x.hi ? num(x.lo) : num(x.lo) + ' ~ ' + num(x.hi); }
function last(d) { return num(d.measured[d.measured.length - 1].value); }
function state(i) {
  if (i.state === 'closed') return t('已关');
  if (i.fixed) return t('设计已改，之后连着 {n} 块合格，可以关单', { n: i.passed_since });
  return t('等设计改');
}
async function load() {
  try { boards.value = (await get('/boards')).boards; err.value = ''; } catch (e) { err.value = e.message; }
  loaded.value = true;
}
async function run(f) {
  busy.value = true;
  try { await f(); await load(); } catch (e) { err.value = e.message; }
  busy.value = false;
}
function confirm(b, d) { return run(() => post('/boards/' + encodeURIComponent(b.name) + '/issues', { code: d.test.code })); }
function close(i) { return run(() => post('/boards/issues/' + i.id + '/close', {})); }
async function save(i, kind) {
  try {
    const r = await get('/boards/issues/' + i.id);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([kind === 'json' ? JSON.stringify(r.issue, null, 1) + '\n' : r.page]));
    a.download = r.issue.id + '.' + kind;
    a.click();
    URL.revokeObjectURL(a.href);
  } catch (e) { err.value = e.message; }
}
onMounted(load);
</script>

<style scoped>
.tag { border: 1px solid #15803d; color: #15803d; border-radius: 4px; padding: 0 8px; font-size: 13px; }
.tag.warn { border-color: #b45309; color: #b45309; }
.issue { border: 1px solid #b91c1c; border-radius: 6px; padding: 8px 12px; margin: 8px 0; }
.issue h3 { margin: 0 0 4px; color: #b91c1c; }
.scroll { overflow-x: auto; }
.tbl { width: 100%; border-collapse: collapse; font-size: 13px; margin: 6px 0; }
.tbl th, .tbl td { border-bottom: 1px solid #eef0f5; padding: 3px 6px; text-align: left; }
.acts { display: flex; flex-wrap: wrap; gap: 4px; }
.ok { color: #15803d; } .bad { color: #b91c1c; }
.btn.sm { padding: 1px 8px; font-size: 12px; }
</style>
