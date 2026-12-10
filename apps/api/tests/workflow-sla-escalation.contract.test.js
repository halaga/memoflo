import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateCreateWorkflowStep } from "../src/modules/workflow/workflow.validator.js";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(currentDirectory, "..");
const webRoot = path.resolve(apiRoot, "../web");

function validStep(overrides = {}) {
    return {
        order: 1,
        name: "Finance review",
        action: "approve",
        position: "position-1",
        ...overrides,
    };
}

test("workflow stage accepts an optional positive SLA duration", () => {
    assert.doesNotThrow(() => validateCreateWorkflowStep(validStep({ slaHours: 24 })));
    assert.doesNotThrow(() => validateCreateWorkflowStep(validStep({ slaHours: null })));
});

test("workflow stage rejects invalid SLA durations", () => {
    assert.throws(() => validateCreateWorkflowStep(validStep({ slaHours: 0 })), /Stage SLA/);
    assert.throws(() => validateCreateWorkflowStep(validStep({ slaHours: 9000 })), /Stage SLA/);
    assert.throws(() => validateCreateWorkflowStep(validStep({ slaHours: "not-a-number" })), /Stage SLA/);
});

test("escalation rules require a bounded threshold and tenant position reference", () => {
    assert.doesNotThrow(() => validateCreateWorkflowStep(validStep({
        escalationRules: [{ afterHours: 4, position: "position-2" }],
    })));
    assert.throws(() => validateCreateWorkflowStep(validStep({
        escalationRules: [{ afterHours: 0.1, position: "position-2" }],
    })), /Escalation thresholds/);
    assert.throws(() => validateCreateWorkflowStep(validStep({
        escalationRules: [{ afterHours: 4 }],
    })), /responsible position/);
    assert.throws(() => validateCreateWorkflowStep(validStep({
        escalationRules: Array.from({ length: 11 }, (_, index) => ({
            afterHours: index + 1,
            position: `position-${index + 2}`,
        })),
    })), /no more than 10/);
});

test("escalation thresholds must be unique within a stage", () => {
    assert.throws(() => validateCreateWorkflowStep(validStep({
        escalationRules: [
            { afterHours: 4, position: "position-2" },
            { afterHours: 4, position: "position-3" },
        ],
    })), /must be unique/);
});

test("SLA scheduler uses tenant-scoped atomic markers and running instances only", () => {
    const source = fs.readFileSync(
        path.join(apiRoot, "src/modules/workflow/workflow.sla.scheduler.js"),
        "utf8",
    );
    assert.match(source, /status:\s*"running"/);
    assert.match(source, /company:\s*instance\.company/);
    assert.match(source, /escalationsSent:\s*\{\s*\$ne:\s*marker\s*\}/);
    assert.match(source, /currentStepNextEscalationAt/);
    assert.match(source, /\$addToSet:\s*\{\s*escalationsSent:\s*marker\s*\}/);
});

test("workflow snapshots and stage transitions persist SLA clocks", () => {
    const source = fs.readFileSync(
        path.join(apiRoot, "src/modules/workflow/workflow.engine.js"),
        "utf8",
    );
    assert.match(source, /slaHours:\s*step\.slaHours/);
    assert.match(source, /escalationRules:\s*\(step\.escalationRules/);
    assert.match(source, /\.\.\.buildStageClock\(firstStep\)/);
    assert.match(source, /\.\.\.buildStageClock\(nextStep\)/);
});

test("workflow SLA scheduler is connected to the API server lifecycle", () => {
    const source = fs.readFileSync(path.join(apiRoot, "src/server.js"), "utf8");
    assert.match(source, /WorkflowSlaScheduler\.start\(\)/);
    assert.match(source, /WorkflowSlaScheduler\.stop\(\)/);
});

test("memo workflow panel displays the active stage SLA deadline", () => {
    const source = fs.readFileSync(
        path.join(webRoot, "src/components/workflow/WorkflowInstancePanel.vue"),
        "utf8",
    );
    assert.match(source, /Stage SLA/);
    assert.match(source, /currentStepDueAt/);
    assert.match(source, /Overdue — SLA exceeded/);
});

test("workflow administration exposes stage SLA and escalation controls", () => {
    const source = fs.readFileSync(
        path.join(webRoot, "src/views/administration/WorkflowSettingsView.vue"),
        "utf8",
    );
    assert.match(source, /Stage service target/);
    assert.match(source, /SLA duration \(hours\)/);
    assert.match(source, /Add escalation rule/);
    assert.match(source, /Escalate to position/);
});
