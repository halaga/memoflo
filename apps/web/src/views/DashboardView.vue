<script setup>
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import { api } from "../services/api";
const memos = ref([]);
const loading = ref(true);
const error = ref("");
const employee = (() => {
    try { return JSON.parse(localStorage.getItem("memoflo_employee") || "null"); }
    catch { return null; }
})();
const permissions = employee?.role?.permissions || [];
const can = (permission) => permissions.includes("*") || permissions.includes(permission);
const dashboardLinks = [
    { label: "Create a memo", description: "Send a memo or submit a business request.", to: "/memos/create", permission: "memos.create", icon: "memo" },
    { label: "Review approvals", description: "Act on items waiting for your decision.", to: "/approvals", permission: "memos.approve", icon: "approval" },
    { label: "Manage inventory", description: "View and update company inventory.", to: "/administration/inventory", permission: "inventory.view", icon: "box" },
    { label: "Finance workspace", description: "Review bills and payment activity.", to: "/finance", permission: "finance.view", icon: "wallet" },
    { label: "Procurement", description: "Manage procurement requests.", to: "/procurement", permission: "procurement.view", icon: "package" },
    { label: "Leave management", description: "View leave requests and balances.", to: "/leave", permission: "leave.view", icon: "calendar" },
];
const availableLinks = computed(() => dashboardLinks.filter((item) => can(item.permission)));
onMounted(async () => {
    if (!can("memos.view")) {
        loading.value = false;
        return;
    }
    try {
        const result = await api.listMemos();
        memos.value = Array.isArray(result)
            ? result
            : result?.memos || result?.data || [];
    }
    catch (err) {
        error.value = err.message || "Failed to load dashboard.";
    }
    finally {
        loading.value = false;
    }
});
const totalMemos = computed(() => memos.value.length);
const pendingMemos = computed(() => memos.value.filter((memo) => ["Pending", "In Review"].includes(memo.status)).length);
const completedMemos = computed(() => memos.value.filter((memo) => memo.status === "Completed").length);
const rejectedMemos = computed(() => memos.value.filter((memo) => memo.status === "Rejected").length);
const recentMemos = computed(() => memos.value.slice(0, 5));
function serviceName(memo) {
    return memo.businessService?.name || "General Memo";
}
function formatDate(date) {
    if (!date)
        return "-";
    return new Date(date).toLocaleDateString("en-NG", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}
</script>

<template>
<div class="page">
  <div class="page-header">
    <div>
      <h1>
        Dashboard
      </h1>
      <p>
        Overview of your MemoFlo workspace.
      </p>
    </div>
    <RouterLink v-if="can('memos.create')" to="/memos/create" class="btn btn-primary">
      + Create Memo
    </RouterLink>
  </div>
  <div v-if="error" class="alert alert-error">
    {{ error }}
  </div>
  <section v-if="availableLinks.length" class="dashboard-role-grid" aria-label="Your permitted workspaces">
    <RouterLink v-for="item in availableLinks" :key="item.to" :to="item.to" class="card dashboard-role-card">
      <span class="dashboard-role-icon">{{ item.icon }}</span>
      <span><strong>{{ item.label }}</strong><small>{{ item.description }}</small></span>
      <span aria-hidden="true">→</span>
    </RouterLink>
  </section>
  <div v-if="can('memos.view')" class="stats-grid">
    <div class="stat-card">
      <span class="stat-label">
        Total Memos
      </span>
      <strong class="stat-value">
        {{ totalMemos }}
      </strong>
    </div>
    <div class="stat-card">
      <span class="stat-label">
        Pending
      </span>
      <strong class="stat-value">
        {{ pendingMemos }}
      </strong>
    </div>
    <div class="stat-card">
      <span class="stat-label">
        Completed
      </span>
      <strong class="stat-value">
        {{ completedMemos }}
      </strong>
    </div>
    <div class="stat-card">
      <span class="stat-label">
        Rejected
      </span>
      <strong class="stat-value">
        {{ rejectedMemos }}
      </strong>
    </div>
  </div>
  <section v-if="can('memos.view')" class="card">
    <div class="card-header">
      <div>
        <h2>
          Recent Memos
        </h2>
        <p>
          Your latest memo activity.
        </p>
      </div>
      <RouterLink to="/memos" class="text-link">
        View all
      </RouterLink>
    </div>
    <div v-if="loading" class="empty-state">
      Loading memos...
    </div>
    <div v-else-if="recentMemos.length === 0" class="empty-state">
      No memos found.
    </div>
    <div v-else class="table-wrapper">
      <table class="data-table">
        <thead>
          <tr>
            <th>
              Reference
            </th>
            <th>
              Title
            </th>
            <th>
              Service
            </th>
            <th>
              Status
            </th>
            <th>
              Date
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="memo in recentMemos" :key="memo._id">
            <td>
              <RouterLink
                  :to="`/memos/${memo._id}`"
                  class="text-link"
                >
                {{ memo.referenceNo || "—" }}
              </RouterLink>
            </td>
            <td>
              {{ memo.title }}
            </td>
            <td>
              {{ serviceName(memo) }}
            </td>
            <td>
              <span class="status-badge">
                {{ memo.status || "Draft" }}
              </span>
            </td>
            <td>
              {{ formatDate(memo.createdAt) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
  <section v-if="!availableLinks.length && !can('memos.view')" class="card empty-state">
    Your dashboard is ready. No additional workspaces have been assigned to your role yet.
  </section>
</div>
</template>

