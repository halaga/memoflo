import WorkflowInstance from "./workflowInstance.model.js";
import WorkflowResolver from "./workflow.resolver.js";
import NotificationService from "../notification/notification.service.js";
import MemoEventService from "../memo-event/memoEvent.service.js";

const DEFAULT_INTERVAL_MS = 60 * 1000;
const MAX_BATCH_SIZE = 100;

function activeStepSnapshot(instance) {
    const stepId = String(instance.currentStep?._id || instance.currentStep || "");
    return (instance.workflowSnapshot?.steps || []).find(
        (step) => String(step._id) === stepId,
    ) || null;
}

function elapsedHours(startedAt, now) {
    return Math.max(0, (now.getTime() - new Date(startedAt).getTime()) / 3600000);
}

class WorkflowSlaScheduler {
    constructor() {
        this.timer = null;
        this.running = false;
    }

    start(intervalMs = DEFAULT_INTERVAL_MS) {
        if (this.timer) return;

        const safeInterval = Math.max(15000, Number(intervalMs) || DEFAULT_INTERVAL_MS);
        this.timer = setInterval(() => {
            this.runOnce().catch((error) => {
                console.error("Workflow SLA scheduler error:", error.message);
            });
        }, safeInterval);
        this.timer.unref?.();

        // Run once shortly after boot rather than waiting for the first interval.
        setTimeout(() => {
            this.runOnce().catch((error) => {
                console.error("Workflow SLA scheduler startup check failed:", error.message);
            });
        }, 5000).unref?.();
    }

    stop() {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
    }

    async runOnce(now = new Date()) {
        if (this.running) return { skipped: true, processed: 0 };
        this.running = true;

        try {
            const instances = await WorkflowInstance.find({
                status: "running",
                currentStep: { $ne: null },
                currentStepStartedAt: { $ne: null },
                $or: [
                    {
                        currentStepDueAt: { $lte: now },
                        slaBreachedAt: null,
                    },
                    { currentStepNextEscalationAt: { $lte: now } },
                ],
                isActive: true,
                deletedAt: null,
            })
                .sort({ currentStepStartedAt: 1 })
                .limit(MAX_BATCH_SIZE)
                .lean();

            let processed = 0;
            for (const instance of instances) {
                await this.processInstance(instance, now);
                processed += 1;
            }

            return { skipped: false, processed };
        } finally {
            this.running = false;
        }
    }

    async processInstance(instance, now) {
        const step = activeStepSnapshot(instance);
        if (!step || !instance.currentStepStartedAt) return;

        const startedAt = new Date(instance.currentStepStartedAt);
        const elapsed = elapsedHours(startedAt, now);
        const resourceLink = instance.resourceType === "memo"
            ? `/memos/${instance.resourceId}`
            : "";
        const currentApprovers = (instance.currentApprovers || []).map(String);
        const assignedRecipients = currentApprovers.length
            ? currentApprovers
            : (instance.currentEmployee ? [String(instance.currentEmployee)] : []);

        const slaHours = Number(step.slaHours);
        if (
            Number.isFinite(slaHours)
            && slaHours > 0
            && elapsed >= slaHours
            && !instance.slaBreachedAt
        ) {
            const claim = await WorkflowInstance.updateOne({
                _id: instance._id,
                company: instance.company,
                status: "running",
                currentStep: instance.currentStep,
                slaBreachedAt: null,
                isActive: true,
                deletedAt: null,
            }, {
                $set: {
                    slaBreachedAt: now,
                    currentStepDueAt: null,
                },
            });

            if (claim.modifiedCount) {
                for (const recipient of assignedRecipients) {
                    await NotificationService.create({
                        company: instance.company,
                        recipient,
                        type: "workflow.sla",
                        title: "Workflow stage SLA exceeded",
                        message: `${step.name} has exceeded its ${slaHours}-hour target. Please take action.`,
                        link: resourceLink,
                        data: { workflowInstance: instance._id, workflowStep: step._id },
                    }).catch((error) => {
                        console.error("Workflow SLA notification failed:", error.message);
                    });
                }

                if (instance.resourceType === "memo") {
                    await MemoEventService.record({
                        company: instance.company,
                        memo: instance.resourceId,
                        type: "workflow.sla.breached",
                        title: "Workflow stage SLA exceeded",
                        description: `${step.name} exceeded its ${slaHours}-hour service target.`,
                        workflowStep: instance.currentStep,
                        metadata: {
                            workflowInstance: instance._id,
                            stepName: step.name,
                            slaHours,
                        },
                    }).catch((error) => {
                        console.error("Workflow SLA event failed:", error.message);
                    });
                }
            }
        }

        const rules = [...(step.escalationRules || [])]
            .map((rule, index) => ({ ...rule, index }))
            .sort((a, b) => Number(a.afterHours) - Number(b.afterHours));

        const failedEscalationThresholds = [];

        for (const rule of rules) {
            const afterHours = Number(rule.afterHours);
            const marker = `${step._id}:${rule.index}`;
            if (!Number.isFinite(afterHours) || elapsed < afterHours) continue;
            if ((instance.escalationsSent || []).includes(marker)) continue;

            const claim = await WorkflowInstance.updateOne({
                _id: instance._id,
                company: instance.company,
                status: "running",
                currentStep: instance.currentStep,
                escalationsSent: { $ne: marker },
                isActive: true,
                deletedAt: null,
            }, {
                $addToSet: { escalationsSent: marker },
            });
            if (!claim.modifiedCount) continue;

            let notificationDelivered = false;
            try {
                const assignment = await WorkflowResolver.resolvePosition(
                    rule.positionId,
                    instance.company,
                );
                const recipient = assignment.employee._id;
                await NotificationService.create({
                    company: instance.company,
                    recipient,
                    type: "workflow.escalation",
                    title: `Workflow escalation: ${step.name}`,
                    message: rule.message || `${step.name} has been waiting for ${afterHours} hours and requires your attention.`,
                    link: resourceLink,
                    data: {
                        workflowInstance: instance._id,
                        workflowStep: step._id,
                        thresholdHours: afterHours,
                    },
                });
                notificationDelivered = true;

                if (instance.resourceType === "memo") {
                    await MemoEventService.record({
                        company: instance.company,
                        memo: instance.resourceId,
                        type: "workflow.escalated",
                        title: `Workflow escalated: ${step.name}`,
                        description: `The stage was escalated to ${assignment.position.title} after ${afterHours} hours.`,
                        workflowStep: instance.currentStep,
                        metadata: {
                            workflowInstance: instance._id,
                            stepName: step.name,
                            thresholdHours: afterHours,
                        },
                    });
                }
            } catch (error) {
                // Retry only when notification delivery itself failed. Once the
                // notification exists, keep the marker even if event logging fails.
                if (!notificationDelivered) {
                    failedEscalationThresholds.push(afterHours);
                    await WorkflowInstance.updateOne({
                        _id: instance._id,
                        company: instance.company,
                        status: "running",
                        currentStep: instance.currentStep,
                    }, {
                        $pull: { escalationsSent: marker },
                    });
                }
                console.error("Workflow escalation processing failed:", error.message);
            }
        }

        const pendingThresholds = rules
            .filter((rule) => {
                const marker = `${step._id}:${rule.index}`;
                return !(instance.escalationsSent || []).includes(marker);
            })
            .map((rule) => Number(rule.afterHours))
            .filter((hours) => Number.isFinite(hours) && hours > elapsed)
            .sort((a, b) => a - b);
        const nextEscalationAt = failedEscalationThresholds.length
            ? now
            : pendingThresholds.length
                ? new Date(startedAt.getTime() + pendingThresholds[0] * 60 * 60 * 1000)
                : null;

        await WorkflowInstance.updateOne({
            _id: instance._id,
            company: instance.company,
            status: "running",
            currentStep: instance.currentStep,
            isActive: true,
            deletedAt: null,
        }, {
            $set: { currentStepNextEscalationAt: nextEscalationAt },
        });
    }
}

export default new WorkflowSlaScheduler();
