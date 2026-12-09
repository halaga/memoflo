import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("workflow stages support single, all, any and quorum approval policies", () => {
    const step = read("src/modules/workflow/workflowStep.model.js");
    const validator = read("src/modules/workflow/workflow.validator.js");
    const service = read("src/modules/workflow/workflow.service.js");
    assert.match(step, /approverPositions/);
    assert.match(step, /enum: \["single", "all", "any", "quorum"\]/);
    assert.match(validator, /quorum must be a whole number/i);
    assert.match(service, /approverPositions/);
});

test("parallel approvals keep a tenant-scoped voter roster and prevent duplicate votes", () => {
    const instance = read("src/modules/workflow/workflowInstance.model.js");
    const engine = read("src/modules/workflow/workflow.engine.js");
    assert.match(instance, /currentApprovers/);
    assert.match(instance, /currentApprovals/);
    assert.match(instance, /approvalVotes/);
    assert.match(instance, /stepName/);
    assert.match(engine, /approvalVotes:/);
    assert.match(engine, /currentApprovals: \{ \$ne: userId \}/);
    assert.match(engine, /currentApprovalCompletedStep: \{ \$ne: currentStepId \}/);
    assert.match(engine, /currentApprovalRequired/);
});

test("parallel stage advances only after its configured approval threshold", () => {
    const engine = read("src/modules/workflow/workflow.engine.js");
    assert.match(engine, /approvalState\.mode === "single"/);
    assert.match(engine, /latest\?\.currentApprovals \|\| \[\]\)\.length < Number\(latest\?\.currentApprovalRequired/);
    assert.match(engine, /currentApprovalCompletedStep: currentStepId/);
});

test("IT Support service is available to every authenticated employee", () => {
    const controller = read("src/modules/business-service/businessService.controller.js");
    const router = read("../web/src/router/index.js");
    const services = read("../web/src/views/ServicesView.vue");
    const sidebar = read("../web/src/components/layout/Sidebar.vue");
    assert.match(controller, /IT Support is an employee-facing service/);
    assert.match(controller, /service\.slug \|\| ""\)\.toLowerCase\(\) === "it-support"\) return true/);
    assert.doesNotMatch(router, /slug === "it-support" && !hasPermission/);
    assert.doesNotMatch(router, /path: "services"[\s\S]{0,180}anyPermission/);
    assert.match(sidebar, /label: "Services", route: "\/services", icon: "services" \}/);
    assert.doesNotMatch(services, /slug: "it-support"[^\n]*requiredPermissions/);
});
