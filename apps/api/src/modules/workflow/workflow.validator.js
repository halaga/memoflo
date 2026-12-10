const ACTIONS = [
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
export function validateCreateWorkflow(payload) {
    if (!payload.name?.trim()) {
        throw new Error("Workflow name is required");
    }
    if (!payload.code?.trim()) {
        throw new Error("Workflow code is required");
    }
}
export function validateCreateWorkflowStep(payload) {
    const order = Number(payload.order);
    if (!Number.isInteger(order) || order < 1) {
        throw new Error("Step order must be a positive integer");
    }
    if (!payload.name?.trim()) {
        throw new Error("Step name is required");
    }
    if (!ACTIONS.includes(payload.action)) {
        throw new Error(`Invalid workflow action: ${payload.action}`);
    }
    const approverPositions = Array.isArray(payload.approverPositions)
        ? [...new Set(payload.approverPositions.filter(Boolean).map((id) => String(id)))]
        : [];
    const approvalMode = payload.approvalMode || "single";
    if (!["single", "all", "any", "quorum"].includes(approvalMode)) {
        throw new Error("Invalid parallel approval mode");
    }
    if (!payload.position && !approverPositions.length) {
        throw new Error("At least one responsible position is required");
    }
    if (approvalMode === "quorum") {
        const quorum = Number(payload.quorumCount);
        const available = new Set([
            ...(payload.position ? [String(payload.position?._id || payload.position)] : []),
            ...approverPositions,
        ]).size;
        if (!Number.isInteger(quorum) || quorum < 1 || quorum > available) {
            throw new Error("Quorum must be a whole number between 1 and the number of assigned approver positions");
        }
    }
    if (payload.assignmentRule !== undefined && !["fixed_position", "beneficiary_sbu_head"].includes(payload.assignmentRule)) {
        throw new Error("Invalid workflow assignment rule");
    }
    if (payload.slaHours !== undefined && payload.slaHours !== null && payload.slaHours !== "") {
        const slaHours = Number(payload.slaHours);
        if (!Number.isFinite(slaHours) || slaHours <= 0 || slaHours > 8760) {
            throw new Error("Stage SLA must be greater than zero and no more than 8,760 hours");
        }
    }
    if (payload.escalationRules !== undefined) {
        if (!Array.isArray(payload.escalationRules)) {
            throw new Error("Escalation rules must be a list");
        }
        if (payload.escalationRules.length > 10) {
            throw new Error("A workflow stage can have no more than 10 escalation rules");
        }
        const thresholds = new Set();
        for (const rule of payload.escalationRules) {
            const afterHours = Number(rule?.afterHours);
            const position = rule?.position?._id || rule?.position;
            if (!Number.isFinite(afterHours) || afterHours < 0.25 || afterHours > 8760) {
                throw new Error("Escalation thresholds must be between 0.25 and 8,760 hours");
            }
            if (!position) {
                throw new Error("Every escalation rule must have a responsible position");
            }
            if (thresholds.has(afterHours)) {
                throw new Error("Escalation thresholds must be unique within a stage");
            }
            thresholds.add(afterHours);
        }
    }
}
export { ACTIONS };
