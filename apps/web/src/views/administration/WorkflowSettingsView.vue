<script setup>
import { computed, nextTick, onMounted, ref } from "vue";
import { api, normalizeList } from "../../services/api";
import AppIcon from "../../components/ui/AppIcon.vue";
const workflows = ref([]);
const positions = ref([]);
const services = ref([]);
const selectedId = ref("");
const selectedWorkflow = ref(null);
const loading = ref(true);
const saving = ref(false);
const error = ref("");
const success = ref("");
const showWorkflow = ref(false);
const showStep = ref(false);
const editingStep = ref(null);
const workflowForm = ref({
    name: "",
    code: "",
    description: "",
    businessService: "",
});
const stepForm = ref({
    name: "",
    action: "approve",
    position: "",
    approverPositions: [],
    approvalMode: "single",
    quorumCount: 1,
    slaHours: "",
    escalationRules: [],
    assignmentRule: "fixed_position",
    required: true,
    allowDelegate: false,
});
const actions = [
    "submit",
    "minute",
    "approve",
    "reject",
    "forward",
    "review",
    "complete",
    "archive",
    "cancel",
    "reopen",
    "resubmit",
    "pay",
    "receive",
    "acknowledge",
];
const sortedSteps = computed(() => {
    return [...(selectedWorkflow.value?.steps || [])].sort((a, b) => a.order - b.order);
});
const unassignedSteps = computed(() => sortedSteps.value.filter((step) => {
    if (step.assignmentRule === "beneficiary_sbu_head") return false;
    const selectedIds = [step.position?._id || step.position, ...(step.approverPositions || []).map((item) => item?._id || item)].filter(Boolean);
    if (!selectedIds.length) return true;
    return selectedIds.some((id) => {
        const position = positions.value.find((item) => String(item._id) === String(id));
        return !position?.occupant;
    });
}));
async function load() {
    loading.value = true;
    error.value = "";
    try {
        const [workflowResult, positionResult, serviceResult] = await Promise.all([
            api.listWorkflows(),
            api.listPositions(),
            api.listBusinessServices(),
        ]);
        workflows.value = normalizeList(workflowResult);
        positions.value = normalizeList(positionResult);
        services.value = normalizeList(serviceResult);
        if (selectedId.value &&
            workflows.value.some((item) => item._id === selectedId.value)) {
            await selectWorkflow(selectedId.value);
        }
        else if (workflows.value[0]) {
            await selectWorkflow(workflows.value[0]._id);
        }
    }
    catch (err) {
        error.value = err.message || "Unable to load workflows.";
    }
    finally {
        loading.value = false;
    }
}
async function selectWorkflow(id) {
    selectedId.value = id;
    const result = await api.getWorkflow(id);
    const object = result?.data || result;
    selectedWorkflow.value = {
        ...(object?.workflow || object),
        steps: object?.steps ||
            object?.workflow?.steps ||
            [],
    };
    workflowForm.value = {
        name: selectedWorkflow.value.name || "",
        code: selectedWorkflow.value.code || "",
        description: selectedWorkflow.value.description || "",
        businessService: selectedWorkflow.value.businessService?._id ||
            selectedWorkflow.value.businessService ||
            "",
    };
    showStep.value = false;
    success.value = "";
}
function openNewWorkflow() {
    workflowForm.value = {
        name: "",
        code: "",
        description: "",
        businessService: "",
    };
    showWorkflow.value = true;
    error.value = "";
    success.value = "";
}
async function createWorkflow() {
    if (!workflowForm.value.name.trim()) {
        error.value = "Workflow name is required.";
        return;
    }
    if (!workflowForm.value.code.trim()) {
        error.value = "Workflow code is required.";
        return;
    }
    saving.value = true;
    error.value = "";
    try {
        const result = await api.createWorkflow(workflowForm.value);
        const created = result?.data || result;
        showWorkflow.value = false;
        await load();
        if (created?._id) {
            await selectWorkflow(created._id);
        }
        success.value = "Workflow definition created.";
    }
    catch (err) {
        error.value = err.message || "Unable to create workflow.";
    }
    finally {
        saving.value = false;
    }
}
async function openNewStep() {
    editingStep.value = null;
    stepForm.value = {
        name: "",
        action: "approve",
        position: "",
        approverPositions: [],
        approvalMode: "single",
        quorumCount: 1,
        slaHours: "",
        escalationRules: [],
        assignmentRule: "fixed_position",
        required: true,
        allowDelegate: false,
    };
    showStep.value = true;
    error.value = "";
    await nextTick();
    document.querySelector(".workflow-step-editor")?.scrollIntoView({
        behavior: "smooth",
        block: "center"
    });
}
async function editStep(step) {
    editingStep.value = step;
    stepForm.value = {
        name: step.name || "",
        action: step.action || "approve",
        position: step.position?._id || step.position || "",
        approverPositions: (step.approverPositions || []).map((position) => position?._id || position),
        approvalMode: step.approvalMode || "single",
        quorumCount: Number(step.quorumCount || 1),
        slaHours: step.slaHours ?? "",
        escalationRules: (step.escalationRules || []).map((rule) => ({
            afterHours: Number(rule.afterHours || 1),
            position: rule.position?._id || rule.position || "",
            message: rule.message || "Workflow stage requires attention.",
        })),
        assignmentRule: step.assignmentRule || "fixed_position",
        required: step.required !== false,
        allowDelegate: step.allowDelegate === true,
    };
    showStep.value = true;
    error.value = "";
}
function addEscalationRule() {
    stepForm.value.escalationRules.push({
        afterHours: 24,
        position: "",
        message: "Workflow stage requires attention.",
    });
}

function removeEscalationRule(index) {
    stepForm.value.escalationRules.splice(index, 1);
}

async function saveStep() {
    if (!selectedId.value) {
        error.value = "Select a workflow first.";
        return;
    }
    if (!stepForm.value.name.trim()) {
        error.value = "Step name is required.";
        return;
    }
    if (!stepForm.value.position && !stepForm.value.approverPositions.length) {
        error.value = "Select at least one responsible position.";
        return;
    }
    if (stepForm.value.approvalMode === "quorum") {
        const total = stepForm.value.approverPositions.length + (stepForm.value.position ? 1 : 0);
        const quorum = Number(stepForm.value.quorumCount);
        if (!Number.isInteger(quorum) || quorum < 1 || quorum > total) {
            error.value = "Quorum must be between one and the number of selected approver positions.";
            return;
        }
    }
    const escalationThresholds = new Set();
    for (const rule of stepForm.value.escalationRules) {
        const threshold = Number(rule.afterHours);
        if (!Number.isFinite(threshold) || threshold < 0.25 || threshold > 8760 || !rule.position) {
            error.value = "Each escalation needs a valid threshold (at least 15 minutes) and a responsible position.";
            return;
        }
        if (escalationThresholds.has(threshold)) {
            error.value = "Escalation thresholds must be unique.";
            return;
        }
        escalationThresholds.add(threshold);
    }
    saving.value = true;
    error.value = "";
    try {
        const payload = {
            ...stepForm.value,
            slaHours: stepForm.value.slaHours === "" ? null : Number(stepForm.value.slaHours),
            escalationRules: stepForm.value.escalationRules.map((rule) => ({
                ...rule,
                afterHours: Number(rule.afterHours),
            })),
        };
        if (editingStep.value) {
            await api.updateWorkflowStep(selectedId.value, editingStep.value._id, payload);
        }
        else {
            await api.addWorkflowStep(selectedId.value, {
                ...payload,
                order: sortedSteps.value.length + 1,
            });
        }
        await selectWorkflow(selectedId.value);
        showStep.value = false;
        success.value = editingStep.value
            ? "Workflow step updated."
            : "Workflow step added.";
    }
    catch (err) {
        error.value = err.message || "Unable to save workflow step.";
    }
    finally {
        saving.value = false;
    }
}
async function moveStep(step, index, direction) {
    const targetOrder = index + 1 + direction;
    if (targetOrder < 1 || targetOrder > sortedSteps.value.length) return;
    saving.value = true;
    error.value = "";
    try {
        await api.reorderWorkflowStep(selectedId.value, step._id, targetOrder);
        await selectWorkflow(selectedId.value);
        success.value = "Workflow stage order updated.";
    }
    catch (err) {
        error.value = err.message || "Unable to reorder workflow stages.";
    }
    finally {
        saving.value = false;
    }
}
async function toggleWorkflowStatus() {
    if (!selectedWorkflow.value) return;
    const nextActive = selectedWorkflow.value.active === false;
    saving.value = true;
    error.value = "";
    try {
        await api.updateWorkflow(selectedId.value, { active: nextActive });
        await load();
        await selectWorkflow(selectedId.value);
        success.value = nextActive ? "Workflow activated." : "Workflow deactivated.";
    }
    catch (err) {
        error.value = err.message || "Unable to change workflow status.";
    }
    finally {
        saving.value = false;
    }
}
async function removeStep(step) {
    if (!confirm(`Delete "${step.name}"?`)) {
        return;
    }
    saving.value = true;
    error.value = "";
    try {
        await api.deleteWorkflowStep(selectedId.value, step._id);
        await selectWorkflow(selectedId.value);
        success.value = "Workflow step deleted.";
    }
    catch (err) {
        error.value = err.message || "Unable to delete workflow step.";
    }
    finally {
        saving.value = false;
    }
}
async function saveDefinition() {
    if (!selectedId.value) {
        return;
    }
    saving.value = true;
    error.value = "";
    try {
        await api.updateWorkflow(selectedId.value, {
            name: workflowForm.value.name,
            code: workflowForm.value.code,
            description: workflowForm.value.description,
            businessService: workflowForm.value.businessService || null,
        });
        await selectWorkflow(selectedId.value);
        success.value = "Workflow definition saved.";
    }
    catch (err) {
        error.value = err.message || "Unable to save workflow definition.";
    }
    finally {
        saving.value = false;
    }
}
async function removeWorkflow() {
    if (!selectedWorkflow.value) {
        return;
    }
    if (!confirm(`Delete workflow "${selectedWorkflow.value.name}"?`)) {
        return;
    }
    saving.value = true;
    error.value = "";
    try {
        await api.deleteWorkflow(selectedId.value);
        selectedId.value = "";
        selectedWorkflow.value = null;
        await load();
        success.value = "Workflow definition deleted.";
    }
    catch (err) {
        error.value = err.message || "Unable to delete workflow.";
    }
    finally {
        saving.value = false;
    }
}
onMounted(load);
</script>

<template>
<div class="page">
  <div class="page-header">
    <div>
      <span class="page-kicker">
        ADMINISTRATION
      </span>
      <h1>
        Workflow Definitions
      </h1>
      <p>
        Build reusable approval flows for your company's business
        processes.
      </p>
    </div>
    <button
        class="btn btn-primary workflow-primary-button"
        type="button"
        @click="openNewWorkflow"
      >
      <AppIcon name="plus" :size="17" /> Add workflow
    </button>
  </div>
  <div
      v-if="error"
      class="alert alert-error"
    >
    {{ error }}
  </div>
  <div
      v-if="success"
      class="alert alert-success"
    >
    {{ success }}
  </div>
  <div
      v-if="loading"
      class="card empty-state"
    >
    Loading workflows…
  </div>
  <div
      v-else
      class="workflow-builder"
    >
    <aside class="card workflow-list">
      <div class="card-header">
        <h3>
          Definitions
        </h3>
        <span class="count-pill">
          {{ workflows.length }}
        </span>
      </div>
      <button
        v-for="item in workflows"
        :key="item._id"
        type="button"
        class="workflow-list-item"
        :class="{ active: item._id === selectedId }"
        @click="selectWorkflow(item._id)"
      >
        <strong>
          {{ item.name }}
        </strong>
        <small>
          {{ item.code }} · v{{ item.version || 1 }}
        </small>
      </button>
      <button
          type="button"
          class="workflow-list-add"
          @click="openNewWorkflow"
        >
        <AppIcon name="plus" :size="16" /> New workflow
      </button>
    </aside>
    <main
        v-if="selectedWorkflow"
        class="workflow-editor"
      >
      <section class="card">
        <div class="card-header">
          <div>
            <span class="page-kicker">
              DEFINITION
            </span>
            <h2>
              {{ selectedWorkflow.name }}
            </h2>
            <p>
              {{ selectedWorkflow.description || "No description" }}
            </p>
          </div>
          <div class="workflow-definition-actions">
            <span class="workflow-status-pill" :class="selectedWorkflow.active === false ? 'is-inactive' : 'is-active'">
              {{ selectedWorkflow.active === false ? "Inactive" : "Active" }}
            </span>
            <button class="btn btn-secondary" type="button" :disabled="saving" @click="toggleWorkflowStatus">
              {{ selectedWorkflow.active === false ? "Activate" : "Deactivate" }}
            </button>
            <button class="btn btn-danger" type="button" :disabled="saving" @click="removeWorkflow">
              <AppIcon name="trash" :size="15" /> Delete
            </button>
          </div>
        </div>
        <div class="form-row">
          <label>
            Name
            <input
                v-model="workflowForm.name"
                class="input"
              />
          </label>
          <label>
            Code
            <input
                v-model="workflowForm.code"
                class="input"
              />
          </label>
        </div>
        <label>
          Description
          <textarea
              v-model="workflowForm.description"
              class="textarea"
              rows="2"
            >
          </textarea>
        </label>
        <div class="form-actions">
          <button
            class="btn btn-primary"
            type="button"
            :disabled="saving"
            @click="saveDefinition"
          >
            <AppIcon name="check" :size="16" /> Save definition
          </button>
        </div>
      </section>
      <section class="card">
        <div v-if="unassignedSteps.length" class="alert alert-warning workflow-assignment-warning">
          <AppIcon name="users" :size="18" />
          <span>{{ unassignedSteps.length }} workflow position(s) need an assigned office holder before requests can be routed: {{ unassignedSteps.map((step) => step.position?.title || step.name).join(", ") }}.</span>
        </div>
        <div class="card-header">
          <div>
            <h2>
              Workflow steps
            </h2>
            <p>
              Execute the workflow from top to bottom.
            </p>
          </div>
          <button
              class="btn btn-primary"
              type="button"
              :disabled="saving"
              @click="openNewStep"
            >
            <AppIcon name="plus" :size="16" /> Add step
          </button>
        </div>
        <div class="workflow-builder-steps">
          <article
            v-for="(step, index) in sortedSteps"
            :key="step._id"
            class="builder-step"
          >
            <div class="workflow-step-number">
              {{ index + 1 }}
            </div>
            <div class="builder-step-main">
              <strong>
                {{ step.name }}
              </strong>
              <div class="workflow-step-meta">
                <span>
                  {{ step.action }}
                </span>
                <span>
                  {{ step.position?.occupant ? `${step.position.occupant.firstName} ${step.position.occupant.lastName}` : `${step.position?.title || "Primary position"} · assign office holder` }}
                </span>
                <span v-if="step.approvalMode && step.approvalMode !== 'single'">
                  {{ step.approvalMode === "quorum" ? `${step.quorumCount} of ${(step.approverPositions || []).length + (step.position ? 1 : 0)} approvals required` : step.approvalMode === "all" ? "All assigned approvers" : "Any assigned approver" }}
                </span>
                <span v-if="Number(step.slaHours) > 0">
                  SLA: {{ step.slaHours }}h
                </span>
                <span v-if="(step.escalationRules || []).length">
                  {{ step.escalationRules.length }} escalation{{ step.escalationRules.length === 1 ? "" : "s" }}
                </span>
                <span>
                  {{ step.required ? "Required" : "Optional" }}
                </span>
                <span v-if="step.assignmentRule === 'beneficiary_sbu_head'">Beneficiary SBU routing</span>
              </div>
            </div>
            <div class="builder-step-actions">
              <button class="btn btn-secondary workflow-move-button" type="button" :disabled="saving || index === 0" :aria-label="`Move ${step.name} up`" title="Move up" @click="moveStep(step, index, -1)">↑</button>
              <button class="btn btn-secondary workflow-move-button" type="button" :disabled="saving || index === sortedSteps.length - 1" :aria-label="`Move ${step.name} down`" title="Move down" @click="moveStep(step, index, 1)">↓</button>
              <button
                class="btn btn-secondary"
                type="button"
                :disabled="saving"
                @click="editStep(step)"
              >
                <AppIcon name="edit" :size="14" /> Edit
              </button>
              <button
                class="btn btn-danger"
                type="button"
                :disabled="saving"
                @click="removeStep(step)"
              >
                <AppIcon name="trash" :size="14" /> Delete
              </button>
            </div>
          </article>
          <div
              v-if="!sortedSteps.length"
              class="empty-state"
            >
            No steps yet. Add the first step.
          </div>
        </div>
      </section>
      <section
          v-if="showStep"
          class="card workflow-step-editor"
        >
        <div class="card-header">
          <div>
            <span class="page-kicker">
              {{ editingStep ? "EDIT STEP" : "NEW STEP" }}
            </span>
            <h2>
              {{ editingStep ? "Edit workflow step" : "Add workflow step" }}
            </h2>
          </div>
          <button
            class="btn btn-secondary"
            type="button"
            @click="showStep = false"
          >
            <AppIcon name="close" :size="15" /> Close
          </button>
        </div>
        <div class="form-row">
          <label>
            Step name
            <input
              v-model="stepForm.name"
              class="input"
              placeholder="Finance approval"
             />
          </label>
          <label>
            Action
            <select
                v-model="stepForm.action"
                class="input"
              >
              <option
                v-for="action in actions"
                :key="action"
                :value="action"
              >
                {{ action }}
              </option>
            </select>
          </label>
        </div>
        <label>
          Responsible position
          <select
              v-model="stepForm.position"
              class="input"
            >
            <option value="">
              Select position
            </option>
            <option
              v-for="position in positions"
              :key="position._id"
              :value="position._id"
            >
              {{ position.title }}
              {{ position.code ? `— ${position.code}` : "" }}
            </option>
          </select>
        </label>
        <label>
          Additional approver positions
          <select
            v-model="stepForm.approverPositions"
            class="input"
            multiple
            size="5"
          >
            <option
              v-for="position in positions.filter((item) => item._id !== stepForm.position)"
              :key="position._id"
              :value="position._id"
            >
              {{ position.title }}{{ position.code ? ` — ${position.code}` : "" }}
            </option>
          </select>
          <small>Hold Ctrl (Windows) or Command (Mac) to select multiple positions. The responsible position above is also included.</small>
        </label>
        <label>
          Approval rule
          <select v-model="stepForm.approvalMode" class="input">
            <option value="single">Single approver (legacy)</option>
            <option value="all">All assigned approvers</option>
            <option value="any">Any one assigned approver</option>
            <option value="quorum">Minimum number (quorum)</option>
          </select>
        </label>
        <label v-if="stepForm.approvalMode === 'quorum'">
          Required approvals
          <input v-model.number="stepForm.quorumCount" class="input" type="number" min="1" :max="stepForm.approverPositions.length + (stepForm.position ? 1 : 0)" />
        </label>
        <section class="workflow-sla-editor">
          <div class="workflow-sla-heading">
            <div>
              <h3>Stage service target</h3>
              <p>Optional timer for this stage. Leave blank when no SLA applies.</p>
            </div>
          </div>
          <label>
            SLA duration (hours)
            <input
              v-model="stepForm.slaHours"
              class="input"
              type="number"
              min="0.25"
              max="8760"
              step="0.25"
              placeholder="No SLA"
            />
          </label>
          <div class="workflow-escalation-list">
            <div
              v-for="(rule, index) in stepForm.escalationRules"
              :key="index"
              class="workflow-escalation-row"
            >
              <label>
                Escalate after (hours)
                <input
                  v-model.number="rule.afterHours"
                  class="input"
                  type="number"
                  min="0.25"
                  max="8760"
                  step="0.25"
                />
              </label>
              <label>
                Escalate to position
                <select v-model="rule.position" class="input">
                  <option value="">Select position</option>
                  <option v-for="position in positions" :key="position._id" :value="position._id">
                    {{ position.title }}{{ position.code ? ` — ${position.code}` : "" }}
                  </option>
                </select>
              </label>
              <label class="workflow-escalation-message">
                Notification message
                <input v-model="rule.message" class="input" maxlength="500" />
              </label>
              <button class="btn btn-secondary" type="button" @click="removeEscalationRule(index)">
                Remove
              </button>
            </div>
            <button class="btn btn-secondary" type="button" @click="addEscalationRule">
              Add escalation rule
            </button>
          </div>
          <small>Thresholds are measured from when the stage becomes active. The configured position must have an active occupant for delivery.</small>
        </section>
        <label>
          Assignment rule
          <select v-model="stepForm.assignmentRule" class="input">
            <option value="fixed_position">Fixed position</option>
            <option value="beneficiary_sbu_head">Head of Beneficiary SBU</option>
          </select>
          <small>Use Beneficiary SBU routing when the approver changes with the request's selected SBU.</small>
        </label>
        <label class="check-label">
          <input
              v-model="stepForm.required"
              type="checkbox"
            />
          Required step
        </label>
        <label class="check-label">
          <input
              v-model="stepForm.allowDelegate"
              type="checkbox"
            />
          Allow delegation
        </label>
        <div class="form-actions">
          <button
            class="btn btn-primary"
            type="button"
            :disabled="saving"
            @click="saveStep"
          >
            {{ saving ? "Saving…" : "Save step" }}
          </button>
        </div>
      </section>
    </main>
    <div
        v-else
        class="card empty-state"
      >
      Create your first workflow definition.
    </div>
  </div>
  <div
      v-if="showWorkflow"
      class="modal-backdrop"
    >
    <section class="card modal-card">
      <div class="card-header">
        <div>
          <span class="page-kicker">
            NEW DEFINITION
          </span>
          <h2>
            Add workflow
          </h2>
        </div>
        <button
            class="btn btn-secondary"
            type="button"
            @click="showWorkflow = false"
          >
          <AppIcon name="close" :size="15" /> Close
        </button>
      </div>
      <label>
        Name
        <input
          v-model="workflowForm.name"
          class="input"
          placeholder="IT Equipment Approval"
         />
      </label>
      <label>
        Code
        <input
          v-model="workflowForm.code"
          class="input"
          placeholder="IT_EQUIPMENT_APPROVAL"
         />
      </label>
      <label>
        Description
        <textarea
            v-model="workflowForm.description"
            class="textarea"
            rows="3"
          >
        </textarea>
      </label>
      <label>
        Business service
        <select
            v-model="workflowForm.businessService"
            class="input"
          >
          <option value="">
            General workflow
          </option>
          <option
            v-for="service in services"
            :key="service._id"
            :value="service._id"
          >
            {{ service.name }}
          </option>
        </select>
      </label>
      <div class="form-actions">
        <button
          class="btn btn-primary"
          type="button"
          :disabled="saving"
          @click="createWorkflow"
        >
          <AppIcon name="check" :size="16" /> {{ saving ? "Creating…" : "Create workflow" }}
        </button>
      </div>
    </section>
  </div>
</div>
</template>


<style scoped>

.workflow-primary-button,.workflow-list-add,.builder-step-actions button,.form-actions button,.card-header button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .45rem;
}
.workflow-list-item {
  display: grid;
  gap: .3rem;
  width: 100%;
  padding: .9rem 1rem;
  border: 1px solid transparent;
  border-radius: 12px;
  text-align: left;
  background: transparent;
  transition: background .15s ease,border-color .15s ease;
}
.workflow-list-item:hover {
  background: var(--surface-muted,#f8fafc);
}
.workflow-list-item.active {
  background: var(--surface-muted,#f1f5f9);
  border-color: var(--border-color,#dbe3ef);
}
.workflow-list-item small {
  color: var(--text-muted,#64748b);
}
.workflow-builder-steps {
  display: grid;
  gap: .75rem;
}
.builder-step {
  display: grid;
  grid-template-columns: 38px minmax(0,1fr) auto;
  align-items: center;
  gap: .9rem;
  padding: 1rem;
  border: 1px solid var(--border-color,#e5e7eb);
  border-radius: 14px;
  background: var(--surface,#fff);
}
.workflow-step-number {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 11px;
  background: var(--surface-muted,#eff6ff);
  font-weight: 800;
  color: var(--primary,#2563eb);
}
.workflow-step-meta {
  display: flex;
  flex-wrap: wrap;
  gap: .45rem;
  margin-top: .4rem;
}
.workflow-step-meta span {
  padding: .25rem .5rem;
  border-radius: 999px;
  background: var(--surface-muted,#f1f5f9);
  font-size: .75rem;
  color: var(--text-muted,#64748b);
}
.builder-step-actions {
  display: flex;
  gap: .4rem;
}
.workflow-primary-button {
  border-radius: 12px;
  padding: .7rem 1rem;
  box-shadow: 0 5px 14px rgba(37,99,235,.15);
}
@media (max-width:640px) {
  .builder-step {
    grid-template-columns: 34px minmax(0,1fr);
  }
  .builder-step-actions {
    grid-column: 1/-1;
    justify-content: flex-end;
  }
  .workflow-builder {
    grid-template-columns: 1fr !important;
  }
}
.workflow-assignment-warning {
  display: flex;
  align-items: flex-start;
  gap: .65rem;
  line-height: 1.5;
}
.workflow-definition-actions {
  display: flex;
  align-items: center;
  gap: .5rem;
  flex-wrap: wrap;
}
.workflow-status-pill {
  display: inline-flex;
  align-items: center;
  padding: .35rem .65rem;
  border-radius: 999px;
  font-size: .75rem;
  font-weight: 700;
}
.workflow-status-pill.is-active {
  background: #dcfce7;
  color: #166534;
}
.workflow-status-pill.is-inactive {
  background: #f1f5f9;
  color: #475569;
}
.workflow-move-button {
  min-width: 34px;
  padding: .35rem .55rem;
  font-size: 1rem;
  line-height: 1;
}
.workflow-sla-editor {
  display: grid;
  gap: 1rem;
  padding: 1rem;
  border: 1px solid var(--border-color, #e2e8f0);
  border-radius: 14px;
  background: var(--surface-muted, rgba(148, 163, 184, 0.06));
}
.workflow-sla-heading h3 {
  margin: 0;
  font-size: 0.95rem;
}
.workflow-sla-heading p,
.workflow-sla-editor > small {
  margin: 0.35rem 0 0;
  color: var(--text-muted, #64748b);
  line-height: 1.5;
}
.workflow-escalation-list {
  display: grid;
  gap: 0.85rem;
}
.workflow-escalation-row {
  display: grid;
  grid-template-columns: minmax(130px, 0.7fr) minmax(180px, 1fr) minmax(220px, 1.4fr) auto;
  align-items: end;
  gap: 0.75rem;
  padding: 0.85rem;
  border: 1px solid var(--border-color, #e2e8f0);
  border-radius: 12px;
  background: var(--surface, #fff);
}
.workflow-escalation-message {
  min-width: 0;
}
@media (max-width: 760px) {
  .workflow-escalation-row {
    grid-template-columns: 1fr;
  }
}
</style>
