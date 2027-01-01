<script setup lang="ts">
import { useAdminI18n } from "@openrin/admin-runtime";
import { AdminListState, AdminPagination } from "@openrin/admin-ui";
import {
  RinBadge,
  RinButton,
  RinCard,
  RinColumn,
  RinDropdownMenu,
  type RinDropdownMenuItem,
  RinRow,
  RinSegmented,
} from "@openrin/ui";
import { Check, ExternalLink, FileText, Trash2, X } from "lucide-vue-next";
import { computed, onMounted, ref } from "vue";
import {
  deleteMomentComment,
  listMomentComments,
  moderateMomentComment,
  type MomentCommentsListResponse,
} from "./api.ts";

const { t } = useAdminI18n();
const PAGE_SIZE = 20;
type Filter = "" | "pending" | "approved" | "rejected";
const filter = ref<Filter>("");
const page = ref(1);
const data = ref<MomentCommentsListResponse>({ items: [], total: 0, pendingCount: 0 });
const loading = ref(false);
const hasLoaded = ref(false);
const error = ref("");

const statusLabels: Record<string, string> = {
  pending: "adminMomentComments.pending",
  approved: "adminMomentComments.approved",
  rejected: "adminMomentComments.rejected",
};

function statusLabel(status: string): string {
  return t(statusLabels[status] ?? "adminMomentComments.status");
}

const filterOptions = computed(() =>
  (["", "pending", "approved", "rejected"] as const).map((tab) => ({
    value: tab,
    label: tab ? statusLabel(tab) : t("adminMomentComments.all"),
    ...(tab === "pending" && data.value.pendingCount > 0
      ? { count: data.value.pendingCount, countTone: "warning" as const }
      : {}),
  })),
);

async function load() {
  loading.value = true;
  error.value = "";
  try {
    data.value = await listMomentComments({
      status: filter.value,
      limit: PAGE_SIZE,
      offset: (page.value - 1) * PAGE_SIZE,
    });
    hasLoaded.value = true;
  } catch {
    error.value = t("adminMomentComments.loadFailed");
  } finally {
    loading.value = false;
  }
}

function selectFilter(next: Filter) {
  filter.value = next;
  page.value = 1;
  void load();
}

function changePage(next: number) {
  page.value = next;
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

function menuItems(itemId: number, status: string): RinDropdownMenuItem[] {
  const menu: RinDropdownMenuItem[] = [];
  if (status !== "rejected") {
    menu.push({
      id: "reject",
      label: t("adminMomentComments.reject"),
      icon: X,
      tone: "danger",
      onSelect: () => {
        void moderate(itemId, "rejected");
      },
    });
  }
  if (status !== "approved") {
    menu.push({
      id: "approve",
      label: t("adminMomentComments.approve"),
      icon: Check,
      onSelect: () => {
        void moderate(itemId, "approved");
      },
    });
  }
  menu.push({
    id: "delete",
    label: t("adminMomentComments.delete"),
    icon: Trash2,
    tone: "danger",
    onSelect: () => {
      void remove(itemId);
    },
  });
  return menu;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

onMounted(load);
</script>

<template>
  <RinColumn :gap="4">
    <RinRow :gap="3" align="center" justify="between" wrap>
      <RinSegmented
        :model-value="filter"
        :options="filterOptions"
        @update:model-value="selectFilter($event as Filter)"
      />
      <RinBadge v-if="data.pendingCount > 0" variant="counter" tone="warning">
        {{ t("adminMomentComments.pendingCount", { count: data.pendingCount }) }}
      </RinBadge>
    </RinRow>

    <p v-if="error" class="rin-text" data-size="xs" style="margin: 0; color: var(--rin-danger, #c0392b);">
      {{ error }}
    </p>

    <AdminListState
      :loading="loading"
      :has-loaded="hasLoaded"
      :empty="data.items.length === 0"
      :loading-text="t('common.loading')"
      :empty-title="t('adminMomentComments.empty')"
    >
      <RinCard
        v-for="item in data.items"
        :key="item.id"
        variant="elevated"
        padding="md"
      >
        <RinRow :gap="3" align="start" justify="between" wrap>
          <RinColumn :gap="1" style="flex: 1 1 14rem; min-width: 0;">
            <RinRow :gap="2" align="center" wrap class="rin-text" data-size="xs">
              <span class="rin-text" data-weight="semibold">{{ item.authorName }}</span>
              <span v-if="item.guestEmail" class="rin-text" data-tone="muted">({{ item.guestEmail }})</span>
              <RinBadge
                v-if="item.status !== 'approved'"
                variant="dot"
                :tone="item.status === 'pending' ? 'warning' : 'muted'"
              >
                {{ statusLabel(item.status) }}
              </RinBadge>
              <a
                class="admin-moment-comment-link"
                :href="item.targetType === 'essay' ? `/essays/${item.targetId}` : `/moments#note-${item.targetId}`"
                target="_blank"
                rel="noopener noreferrer"
                :title="item.targetExcerpt"
              >
                <FileText :size="12" />
                <span>
                  {{ t(item.targetType === "essay" ? "adminMomentComments.essay" : "adminMomentComments.moment") }}
                  #{{ item.targetId }}：{{ item.targetExcerpt }}
                </span>
                <ExternalLink :size="11" />
              </a>
            </RinRow>
            <p class="rin-text" data-size="sm" style="white-space: pre-wrap; word-break: break-word; margin: 0;">
              {{ item.content }}
            </p>
            <RinRow :gap="2" align="center" wrap class="rin-text" data-size="xs" data-tone="muted">
              <span>{{ formatTime(item.createdAt) }}</span>
            </RinRow>
          </RinColumn>

          <RinRow :gap="1" align="center" style="flex-shrink: 0;">
            <RinButton
              v-if="item.status !== 'approved'"
              size="sm"
              variant="secondary"
              @click="moderate(item.id, 'approved')"
            >
              <Check :size="14" />
              <span>{{ t("adminMomentComments.approve") }}</span>
            </RinButton>
            <RinDropdownMenu
              :items="menuItems(item.id, item.status)"
              :aria-label="t('adminMomentComments.actions')"
            />
          </RinRow>
        </RinRow>
      </RinCard>
    </AdminListState>

    <AdminPagination
      :page="page"
      :page-size="PAGE_SIZE"
      :total="data.total"
      :loading="loading"
      @change="changePage"
    />
  </RinColumn>
</template>

<style scoped lang="less">
.admin-moment-comment-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 40rem;
  min-width: 0;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--rin-text-muted);
  font: inherit;
  font-size: inherit;
  text-decoration: none;
  cursor: pointer;
  transition: color var(--rin-motion-fast);

  &:hover {
    color: var(--rin-accent);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
</style>
