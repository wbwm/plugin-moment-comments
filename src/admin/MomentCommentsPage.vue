<script setup lang="ts">
import { useAdminI18n } from "@openrin/admin-runtime";
import { Check, Trash2, X } from "lucide-vue-next";
import { onMounted, ref } from "vue";
import {
  deleteMomentComment,
  listMomentComments,
  moderateMomentComment,
  type MomentCommentsListResponse,
} from "./api.ts";

const { t } = useAdminI18n();
const PAGE_SIZE = 20;
const filter = ref<"" | "pending" | "approved" | "rejected">("");
const page = ref(1);
const data = ref<MomentCommentsListResponse>({ items: [], total: 0, pendingCount: 0 });
const loading = ref(false);
const error = ref("");

async function load() {
  loading.value = true;
  error.value = "";
  try {
    data.value = await listMomentComments({
      status: filter.value,
      limit: PAGE_SIZE,
      offset: (page.value - 1) * PAGE_SIZE,
    });
  } catch {
    error.value = t("adminMomentComments.loadFailed");
  } finally {
    loading.value = false;
  }
}

function selectFilter(next: "" | "pending" | "approved" | "rejected") {
  filter.value = next;
  page.value = 1;
  void load();
}

async function moderate(id: number, status: "approved" | "rejected") {
  try {
    await moderateMomentComment(id, status);
    await load();
  } catch {
    error.value = t("adminMomentComments.saveFailed");
  }
}

async function remove(id: number) {
  if (!window.confirm(t("adminMomentComments.deleteConfirm"))) return;
  try {
    await deleteMomentComment(id);
    await load();
  } catch {
    error.value = t("adminMomentComments.saveFailed");
  }
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

onMounted(load);
</script>

<template>
  <div class="mc-admin">
    <header class="mc-admin-head">
      <div>
        <h1>{{ t("adminMomentComments.title") }}</h1>
        <p>{{ t("adminMomentComments.subtitle") }}</p>
      </div>
      <span v-if="data.pendingCount > 0" class="mc-admin-pending">
        {{ t("adminMomentComments.pendingCount", { count: data.pendingCount }) }}
      </span>
    </header>

    <div class="mc-admin-filters">
      <button
        v-for="item in ['', 'pending', 'approved', 'rejected'] as const"
        :key="item || 'all'"
        type="button"
        :class="{ active: filter === item }"
        @click="selectFilter(item)"
      >
        {{ t(`adminMomentComments.${item || 'all'}`) }}
      </button>
    </div>

    <p v-if="error" class="mc-admin-error">{{ error }}</p>

    <div v-if="loading" class="mc-admin-empty">…</div>
    <div v-else-if="data.items.length === 0" class="mc-admin-empty">
      {{ t("adminMomentComments.empty") }}
    </div>

    <ul v-else class="mc-admin-list">
      <li v-for="item in data.items" :key="item.id" class="mc-admin-card">
        <div class="mc-admin-meta">
          <strong>{{ item.authorName }}</strong>
          <span class="mc-admin-status" :data-status="item.status">
            {{ t(`adminMomentComments.${item.status}`) }}
          </span>
          <time>{{ formatTime(item.createdAt) }}</time>
        </div>
        <p class="mc-admin-content">{{ item.content }}</p>
        <p class="mc-admin-moment" :title="item.momentExcerpt">
          {{ t("adminMomentComments.moment") }} #{{ item.momentId }}：{{ item.momentExcerpt }}
        </p>
        <div class="mc-admin-actions">
          <button v-if="item.status !== 'approved'" type="button" @click="moderate(item.id, 'approved')">
            <Check :size="14" /> {{ t("adminMomentComments.approve") }}
          </button>
          <button v-if="item.status !== 'rejected'" type="button" @click="moderate(item.id, 'rejected')">
            <X :size="14" /> {{ t("adminMomentComments.reject") }}
          </button>
          <button type="button" class="danger" @click="remove(item.id)">
            <Trash2 :size="14" /> {{ t("adminMomentComments.delete") }}
          </button>
        </div>
      </li>
    </ul>

    <nav v-if="data.total > PAGE_SIZE" class="mc-admin-pager">
      <button type="button" :disabled="page <= 1" @click="page--; load()">
        {{ t("adminMomentComments.prev") }}
      </button>
      <span>{{ t("adminMomentComments.pageInfo", { page, total: Math.ceil(data.total / PAGE_SIZE) }) }}</span>
      <button type="button" :disabled="page * PAGE_SIZE >= data.total" @click="page++; load()">
        {{ t("adminMomentComments.next") }}
      </button>
    </nav>
  </div>
</template>

<style scoped>
.mc-admin { max-width: 860px; margin: 0 auto; padding: 24px 16px 48px; }
.mc-admin-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 20px; }
.mc-admin-head h1 { margin: 0 0 4px; font-size: 22px; }
.mc-admin-head p { margin: 0; opacity: .65; font-size: 13px; }
.mc-admin-pending { background: #fff3cd; color: #8a5a00; padding: 4px 10px; border-radius: 999px; font-size: 12px; white-space: nowrap; }
.mc-admin-filters { display: flex; gap: 8px; margin-bottom: 16px; flex-wrap: wrap; }
.mc-admin-filters button { padding: 6px 14px; border: 1px solid var(--rin-border, #d8d8d8); border-radius: 6px; background: transparent; cursor: pointer; }
.mc-admin-filters button.active { background: var(--rin-accent, #17685b); border-color: var(--rin-accent, #17685b); color: #fff; }
.mc-admin-error { color: #c0392b; }
.mc-admin-empty { padding: 40px; text-align: center; opacity: .6; }
.mc-admin-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
.mc-admin-card { border: 1px solid var(--rin-border, #e3e3e3); border-radius: 8px; padding: 14px 16px; }
.mc-admin-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 13px; }
.mc-admin-meta time { margin-left: auto; opacity: .6; }
.mc-admin-status { font-size: 11px; padding: 2px 8px; border-radius: 999px; background: #eee; }
.mc-admin-status[data-status="approved"] { background: #e6f6ec; color: #176b3a; }
.mc-admin-status[data-status="pending"] { background: #fff3cd; color: #8a5a00; }
.mc-admin-status[data-status="rejected"] { background: #fdecea; color: #a93226; }
.mc-admin-content { margin: 10px 0 6px; white-space: pre-wrap; word-break: break-word; }
.mc-admin-moment { margin: 0 0 10px; font-size: 12px; opacity: .6; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mc-admin-actions { display: flex; gap: 8px; }
.mc-admin-actions button { display: inline-flex; align-items: center; gap: 4px; padding: 4px 10px; border: 1px solid var(--rin-border, #d8d8d8); border-radius: 6px; background: transparent; cursor: pointer; font-size: 12px; }
.mc-admin-actions button.danger { color: #c0392b; }
.mc-admin-pager { display: flex; align-items: center; justify-content: center; gap: 14px; margin-top: 20px; }
.mc-admin-pager button { padding: 5px 12px; border: 1px solid var(--rin-border, #d8d8d8); border-radius: 6px; background: transparent; cursor: pointer; }
.mc-admin-pager button:disabled { opacity: .4; cursor: default; }
</style>
