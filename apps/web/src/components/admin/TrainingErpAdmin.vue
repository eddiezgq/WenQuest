<template>
  <!-- 第 191 轮：课程完成 → 企业质量 ERP 的培训记录（只在美国服务器） -->
  <view class="trainerp">
    <text class="wq-muted block">{{ zh
      ? "接上一家企业的问渠质量 ERP 后，登录邮箱属于这个域名的学员每完成一门课，质量 ERP 就收到一条培训记录（邮箱、姓名、课程、完成日期、课程总评），在“来自机器”里由那边的人确认后进培训台账。其他个人信息不发。"
      : "Once a company's quality ERP is connected, each course completed by a learner whose login email is in its domain becomes a training record there (email, name, course, date of completion, course total), waiting under From machines until a person accepts it. Nothing else about the learner is sent." }}</text>
    <text v-if="err" class="wq-error block">{{ err }}</text>

    <view class="wq-card">
      <text class="wq-label strong">{{ zh ? "接一家企业" : "Connect a company" }}</text>
      <text class="wq-muted block">{{ zh
        ? "令牌在对方质量 ERP 的“集成中心”新建，范围选 training:send。令牌加密保存，存好后只显示末 4 位。"
        : "Make the token in the company's Integration centre with the scope training:send. It is kept encrypted; afterwards only its last 4 characters are shown." }}</text>
      <view class="grid">
        <input v-model="f.name" class="wq-input" :placeholder="zh ? '企业名称 *' : 'Company *'" maxlength="120" />
        <input v-model="f.url" class="wq-input" :placeholder="zh ? '质量 ERP 地址 *（https://…）' : 'Quality ERP address * (https://…)'" maxlength="300" />
        <input v-model="f.token" class="wq-input" password :placeholder="zh ? '令牌 *（wqo_…）' : 'Token * (wqo_…)'" maxlength="300" />
        <input v-model="f.domain" class="wq-input" :placeholder="zh ? '学员邮箱域名 *（如 acme.com）' : 'Learners\' email domain * (e.g. acme.com)'" maxlength="253" />
      </view>
      <view class="wq-row">
        <view class="wq-btn primary" :class="{ disabled: busy || !ready }" @click="add">{{ zh ? "接上" : "Connect" }}</view>
      </view>
    </view>

    <view v-if="info && !info.connections.length" class="wq-empty">{{ zh ? "还没有接任何企业，课程完成不会发到任何地方。" : "No company is connected; completed courses are not sent anywhere." }}</view>
    <view v-for="x in info?.connections || []" :key="x.id" class="wq-card">
      <view class="wq-row">
        <text class="strong">{{ x.name }}</text>
        <text class="wq-tag info">@{{ x.domain }}</text>
        <text class="wq-muted">{{ x.url }} · {{ zh ? "令牌" : "token" }} {{ x.token }}</text>
      </view>
      <view class="wq-row">
        <text class="wq-tag ok">{{ zh ? "已发" : "sent" }} {{ x.sent }}</text>
        <text v-if="x.waiting" class="wq-tag info">{{ zh ? "待发" : "waiting" }} {{ x.waiting }}</text>
        <text v-if="x.failed" class="wq-tag live">{{ zh ? "没发成" : "failed" }} {{ x.failed }}</text>
        <text class="wq-link danger" @click="remove(x)">{{ zh ? "断开" : "Disconnect" }}</text>
      </view>
    </view>

    <view v-if="info?.failed.length" class="wq-card">
      <text class="wq-label strong">{{ zh ? "没发成的（重试三次仍失败，或对方拒收）" : "Not sent (failed three retries, or refused)" }}</text>
      <view v-for="i in info.failed" :key="i.id" class="wq-row">
        <text>{{ i.person }}</text><text class="wq-muted">{{ i.course }} · {{ i.completed_on }}</text>
        <text class="wq-error">{{ i.error }}</text>
        <text class="wq-link" @click="resend(i.id)">{{ zh ? "重发" : "Send again" }}</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { ApiError, request } from "../../api";
import { confirmAction } from "../../courseApi";
import { errorText, locale } from "../../i18n";

interface Conn { id: number; name: string; url: string; domain: string; token: string; sent: number; waiting: number; failed: number }
interface Failed { id: number; person: string; course: string; completed_on: string; attempts: number; error: string }
interface Info { connections: Conn[]; failed: Failed[] }

const zh = computed(() => locale.value === "zh");
const info = ref<Info | null>(null);
const err = ref("");
const busy = ref(false);
const f = reactive({ name: "", url: "", token: "", domain: "" });
const ready = computed(() => !!(f.name.trim() && f.url.trim() && f.token.trim() && f.domain.trim()));

function fail(e: unknown) {
  err.value = e instanceof ApiError ? (e.message && /[一-龥A-Za-z]/.test(e.message) ? e.message : errorText(e.code)) : String(e);
}
async function load() {
  try { info.value = await request<Info>("GET", "/api/v1/admin/training-erp"); } catch (e) { fail(e); }
}
async function add() {
  if (busy.value || !ready.value) return;
  busy.value = true; err.value = "";
  try {
    await request("POST", "/api/v1/admin/training-erp",
      { name: f.name.trim(), url: f.url.trim(), token: f.token.trim(), domain: f.domain.trim() });
    Object.assign(f, { name: "", url: "", token: "", domain: "" });
    await load();
  } catch (e) { fail(e); } finally { busy.value = false; }
}
async function remove(x: Conn) {
  const ok = await confirmAction(zh.value
    ? `断开 ${x.name}？还没发出的记录会丢掉，以后 @${x.domain} 的课程完成不再发送。`
    : `Disconnect ${x.name}? Records not yet sent are dropped, and completions by @${x.domain} are no longer sent.`,
    zh.value ? "断开" : "Disconnect", zh.value ? "取消" : "Cancel");
  if (!ok) return;
  err.value = "";
  try { await request("DELETE", `/api/v1/admin/training-erp/${x.id}`); await load(); } catch (e) { fail(e); }
}
async function resend(id: number) {
  err.value = "";
  try {
    const r = await request<{ status: string; error: string | null }>("POST", `/api/v1/admin/training-erp/items/${id}/resend`);
    if (r.status !== "sent" && r.error) err.value = r.error;
    await load();
  } catch (e) { fail(e); }
}
onMounted(load);
</script>

<style scoped>
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px; margin: 10px 0; }
.wq-row { flex-wrap: wrap; gap: 8px; }
.block { display: block; margin-bottom: 8px; }
.strong { font-weight: 600; }
</style>
