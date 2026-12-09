<script setup>
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { api, normalizeList } from "../services/api";
import AppIcon from "../components/ui/AppIcon.vue";
const route = useRoute();
const router = useRouter();
const service = ref(null);
const workspace = ref(null);
const loading = ref(true);
const error = ref("");
const builtIns = {
    "general-memo": { slug: "general-memo", name: "Simple Memo", category: "Communication", description: "Send a direct memo to one or more colleagues. No approval workflow is required.",
        actionType: "memo-simple", moduleId: "communication", icon: "memo" },
    "approval-memo": { slug: "approval-memo", name: "Approval Memo", category: "Communication", description: "Create a memo that moves through your company's configured approval workflow.",
        actionType: "memo-approval", moduleId: "communication", icon: "approval" },
    "email-signature": { slug: "email-signature", name: "Email Signature", category: "Communication", description: "Generate a professional email signature using your company details.",
        actionType: "signature", moduleId: "signature", icon: "mail" },
    "request-leave": { slug: "request-leave", name: "Leave Request", category: "People & HR", description: "Submit leave and follow the HR review process.",
        actionType: "leave", moduleId: "leave", icon: "calendar" },
    "leave-request": { slug: "leave-request", name: "Leave Request", category: "People & HR", description: "Submit leave and follow the HR review process.",
        actionType: "leave", moduleId: "leave", icon: "calendar" },
    "business-purchase-request": { slug: "business-purchase-request", name: "Business Purchase", category: "Business Services",
         description: "Start a business purchase through the unified Approval Memo process.", actionType: "service-request", moduleId: "memos",
        icon: "package" },
    "business-purchase": { slug: "business-purchase", name: "Business Purchase", category: "Business Services",
         description: "Start a business purchase through the unified Approval Memo process.",
        actionType: "service-request", moduleId: "memos", icon: "package" },
    "laptop-request": { slug: "laptop-request", name: "Laptop / Computer Request", category: "IT", description: "Request IT equipment through the unified Approval Memo process.",
        actionType: "service-request", moduleId: "memos", icon: "laptop" },
    "people-directory": { slug: "people-directory", name: "People Directory", category: "People & HR", description: "Find colleagues, roles and departments.",
        actionType: "people", moduleId: "hr", icon: "people" },
    "it-support": { slug: "it-support", name: "IT Support & Maintenance", category: "IT", description: "Log and track support tickets, browse quick-fix guides, and follow troubleshooting through to resolution.",
        actionType: "it-support-center", moduleId: "it", icon: "laptop" },
    "it-maintenance": { slug: "it-maintenance", name: "IT Maintenance Request", category: "IT", description: "Request planned IT equipment or network maintenance through Approval Memo.",
        actionType: "service-request", moduleId: "memos", icon: "settings" },
    "software-installation": { slug: "software-installation", name: "Software Installation Request", category: "IT", description: "Request approved software installation or updates through Approval Memo.",
        actionType: "service-request", moduleId: "memos", icon: "box" },
    "internet-subscription": { slug: "internet-subscription", name: "Internet Subscription", category: "IT", description: "Request internet, Wi-Fi or data subscriptions through the approval process.",
        actionType: "service-request", moduleId: "memos", icon: "wifi" },
    "my-approvals": { slug: "my-approvals", name: "My Approvals", category: "Approvals", description: "Review work waiting for your decision.",
        actionType: "approvals", moduleId: "memos", icon: "check" },
};
const available = computed(() => {
    const id = service.value?.moduleId;
    if (!id)
        return true;
    const module = workspace.value?.modules?.find((item) => item.id === id);
    return module ? Boolean(module.enabled) : true;
});
const actionRoute = computed(() => {
    const item = service.value;
    if (!item)
        return "/services";
    if (item.slug === "it-support") return `/services/it-support/start`;
    switch (item.actionType) {
        case "memo-simple": return "/memos/create?memoType=simple";
        case "memo-approval": return "/memos/create?memoType=approval";
        case "signature": return "/email-signature";
        case "leave": return "/leave";
        case "procurement": return `/memos/create?memoType=approval&service=${encodeURIComponent(item._id || item.slug)}`;
        case "people": return "/people";
        case "approvals": return "/approvals";
        default: return `/memos/create?service=${encodeURIComponent(item._id || item.slug)}`;
    }
});
async function load() {
    loading.value = true;
    error.value = "";
    const slug = String(route.params.slug || "").toLowerCase();
    if (["it-maintenance", "software-installation", "internet-subscription", "it-helpdesk", "it-support-maintenance"].includes(slug)) {
        await router.replace("/services/it-request");
        return;
    }
    const [serviceResult, workspaceResult] = await Promise.allSettled([
        api.listBusinessServices(),
        api.getCompanyWorkspace(),
    ]);
    const dynamicServices = serviceResult.status === "fulfilled"
        ? normalizeList(serviceResult.value, ["services", "businessServices"])
        : [];
    if (workspaceResult.status === "fulfilled")
        workspace.value = workspaceResult.value?.data || workspaceResult.value;
    service.value = dynamicServices.find((item) => String(item.slug || "").toLowerCase() === slug) || builtIns[slug] || null;
    if (service.value && String(service.value.slug || slug).toLowerCase() === "it-support") {
        service.value.name = "IT Support & Maintenance";
        service.value.category = "IT";
        service.value.actionType = "it-support-center";
        service.value.moduleId = "it";
    }
    if (service.value && service.value.actionType === "procurement") {
        // Legacy catalogue entries keep their records but now enter the unified Approval Memo.
        service.value.actionType = "service-request";
        service.value.moduleId = "memos";
        service.value.icon = service.value.icon || "package";
    }
    if (!service.value) {
        error.value = serviceResult.status === "rejected"
            ? "Unable to load the service catalogue. Try again."
            : "Service not found.";
    }
    loading.value = false;
}
watch(() => route.params.slug, load);
onMounted(load);
</script>

<template>
<div class="experience-page service-detail-page">
  <div class="service-breadcrumb">
    <RouterLink to="/services">
      Services
    </RouterLink>
    <AppIcon name="chevron" :size="15" />
    <strong>
      {{ service?.name || "Service details" }}
    </strong>
  </div>
  <section v-if="loading" class="workspace-panel panel-empty">
    Loading service details…
  </section>
  <section v-else-if="error" class="workspace-panel service-detail-state">
    <AppIcon name="file" :size="28" />
    <strong>
      {{ error }}
    </strong>
    <RouterLink to="/services" class="action-secondary">
      Back to services
    </RouterLink>
  </section>
  <template v-else-if="service">
    <section class="service-detail-hero workspace-panel">
      <span class="service-detail-icon">
        <AppIcon :name="service.icon || 'services'" :size="30" />
      </span>
      <div class="service-detail-copy">
        <span class="eyebrow">
          {{ service.category || "Company service" }}
        </span>
        <h1>
          {{ service.name }}
        </h1>
        <p>
          {{ service.description || "Start this service to create a request and track its progress." }}
        </p>
        <div class="service-detail-meta">
          <span>
            <AppIcon name="shield" :size="15" />
            {{ service.actionType || "service-request" }}
          </span>
          <span v-if="service.workflow">
            <AppIcon name="check" :size="15" />
            Workflow configured
          </span>
        </div>
      </div>
      <div class="service-detail-actions">
        <RouterLink v-if="available" :to="actionRoute" class="action-primary">
          <AppIcon name="arrow-right" :size="17" />
          Continue
        </RouterLink>
        <span v-else class="service-disabled-message">
          This service is disabled for your company. Contact your administrator to enable it.
        </span>
        <RouterLink to="/services" class="action-secondary">
          All services
        </RouterLink>
      </div>
    </section>
    <section class="service-detail-grid">
      <article class="workspace-panel service-info-panel">
        <span class="eyebrow">
          HOW IT WORKS
        </span>
        <h2>
          One service, the right workflow.
        </h2>
        <p>
          MemoFlo opens the unified submission form with this service selected. The service catalogue defines the required information; approvals, payment and fulfilment are tracked separately.
        </p>
      </article>
      <article class="workspace-panel service-info-panel">
        <span class="eyebrow">
          AVAILABILITY
        </span>
        <h2>
          {{ available ? "Available to you" : "Currently disabled" }}
        </h2>
        <p>
          {{ available ? "You can continue to the service action." : "The service remains visible so employees know it exists." }}
        </p>
      </article>
    </section>
  </template>
</div>
</template>

<style scoped>
.service-guide-steps {
  margin: 15px 0 0;
  padding-left: 21px;
  color: var(--mf-muted);
  font-size: 13px;
  line-height: 1.7;
}
.service-guide-steps li {
  padding-left: 4px;
  margin: 5px 0;
}
.service-info-panel h2 {
  line-height: 1.35;
}
</style>
