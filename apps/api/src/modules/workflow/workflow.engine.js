import WorkflowRepository from "./workflow.repository.js";
import WorkflowResolver from "./workflow.resolver.js";
import Memo from "../memo/memo.model.js";
import Bill from "../billing/bill.model.js";
import WorkflowInstance from "./workflowInstance.model.js";
import Position from "../position/position.model.js";
import Employee from "../employee/employee.model.js";
import NotificationService from "../notification/notification.service.js";
import MemoEventService from "../memo-event/memoEvent.service.js";

function buildStageClock(step, startedAt = new Date()) {
    const slaHours = Number(step?.slaHours);
    const dueAt = Number.isFinite(slaHours) && slaHours > 0
        ? new Date(startedAt.getTime() + slaHours * 60 * 60 * 1000)
        : null;

    const escalationHours = (step?.escalationRules || [])
        .map((rule) => Number(rule.afterHours))
        .filter((hours) => Number.isFinite(hours) && hours > 0);
    const nextEscalationHours = escalationHours.length
        ? Math.min(...escalationHours)
        : null;

    return {
        currentStepStartedAt: startedAt,
        currentStepDueAt: dueAt,
        currentStepNextEscalationAt: nextEscalationHours === null
            ? null
            : new Date(startedAt.getTime() + nextEscalationHours * 60 * 60 * 1000),
        slaBreachedAt: null,
        escalationsSent: [],
    };
}

function buildWorkflowSnapshot(workflow, steps = []) {
    return {
        workflowId: String(workflow._id),
        name: workflow.name,
        code: workflow.code,
        version: Number(workflow.version || 1),
        capturedAt: new Date(),
        steps: steps.map((step) => ({
            _id: String(step._id),
            order: step.order,
            name: step.name,
            action: step.action,
            positionId: step.position?._id ? String(step.position._id) : (step.position ? String(step.position) : null),
            positionTitle: step.position?.title || (step.assignmentRule === "beneficiary_sbu_head" ? "Head of SBU (Beneficiary SBU)" : ""),
            approverPositions: (step.approverPositions || []).map((position) => ({
                id: String(position?._id || position),
                title: position?.title || "",
            })),
            approvalMode: step.approvalMode || "single",
            quorumCount: Number(step.quorumCount || 1),
            slaHours: step.slaHours === null || step.slaHours === undefined
                ? null
                : Number(step.slaHours),
            escalationRules: (step.escalationRules || []).map((rule) => ({
                afterHours: Number(rule.afterHours),
                positionId: String(rule.position?._id || rule.position),
                positionTitle: rule.position?.title || "",
                message: rule.message || "Workflow stage requires attention.",
            })),
            assignmentRule: step.assignmentRule || "fixed_position",
            required: step.required !== false,
            allowDelegate: step.allowDelegate === true,
        })),
    };
}

class WorkflowEngine {
    async resolveStepAssignment(companyId, step, resourceId) {
        if (!step) return null;
        if (step.assignmentRule === "beneficiary_sbu_head") {
            const memo = await Memo.findOne({
                _id: resourceId,
                company: companyId,
                isActive: true,
                deletedAt: null,
            }).select("beneficiarySBU requestingSbu").lean();
            if (!memo) throw new Error("Memo not found while resolving the SBU approval position");
            const sbuId = memo.beneficiarySBU || memo.requestingSbu;
            if (!sbuId) throw new Error("Select a Beneficiary SBU before submitting this Approval Memo");
            const position = await Position.findOne({
                company: companyId,
                sbu: sbuId,
                workflowRole: "HEAD_OF_SBU",
                isWorkflowNode: true,
                active: true,
                isActive: true,
                deletedAt: null,
            }).select("_id").lean();
            if (!position) throw new Error("No Head of SBU workflow position is configured for the selected Beneficiary SBU");
            return WorkflowResolver.resolvePosition(position._id, companyId);
        }
        if (!step.position) return null;
        return WorkflowResolver.resolvePosition(step.position._id || step.position, companyId);
    }

    async resolveStepAssignments(companyId, step, resourceId) {
        if (!step) return [];
        if (step.assignmentRule === "beneficiary_sbu_head") {
            const resolved = await this.resolveStepAssignment(companyId, step, resourceId);
            return resolved ? [resolved] : [];
        }
        const positionIds = [
            ...(step.position ? [step.position._id || step.position] : []),
            ...(step.approverPositions || []).map((position) => position?._id || position),
        ].filter(Boolean);
        const uniqueIds = [...new Set(positionIds.map(String))];
        if (!uniqueIds.length) return [];
        return WorkflowResolver.resolvePositions(uniqueIds, companyId);
    }

    buildApprovalState(step, assignments) {
        const mode = step.approvalMode || "single";
        const total = assignments.length;
        const required = mode === "all"
            ? total
            : mode === "any"
                ? 1
                : mode === "quorum"
                    ? Number(step.quorumCount || 1)
                    : 1;
        if (mode !== "single" && (!total || required < 1 || required > total)) {
            throw new Error(`The ${step.name} stage has an invalid parallel approval configuration.`);
        }
        return {
            mode,
            required,
            approvers: mode === "single" ? [] : assignments.map((item) => item.employee._id),
        };
    }

    async notify({ company, recipient, title, message, link = "", type = "workflow", createdBy = null, }) {
        if (!recipient)
            return;
        try {
            await NotificationService.create({
                company,
                recipient,
                title,
                message,
                link,
                type,
                createdBy,
            });
        }
        catch (error) {
            // Notification failure must never break the workflow transaction.
            console.error("Notification error:", error.message);
        }
    }
    async notifyMemoOwner(companyId, memoId, title, message, link) {
        const memo = await Memo.findOne({
            _id: memoId,
            company: companyId,
            isActive: true,
        }).select("createdBy");
        if (memo?.createdBy) {
            await this.notify({
                company: companyId,
                recipient: memo.createdBy,
                title,
                message,
                link,
            });
        }
    }
    async start(companyId, workflowId, resourceType, resourceId, userId = null) {
        if (!resourceType) {
            throw new Error("Workflow resource type is required");
        }
        if (!resourceId) {
            throw new Error("Workflow resource ID is required");
        }
        const normalizedResourceType = String(resourceType).toLowerCase();
        const workflow = await WorkflowRepository.findById(workflowId, companyId);
        if (!workflow) {
            throw new Error("Workflow not found");
        }
        if (!workflow.active || !workflow.isActive) {
            throw new Error("Workflow is inactive");
        }
        // The workflow start endpoint accepts a resource ID from the request.
        // Validate ownership before creating an instance or changing the resource.
        if (normalizedResourceType !== "memo") {
            throw new Error("Unsupported workflow resource type");
        }
        const resource = await Memo.findOne({
            _id: resourceId,
            company: companyId,
            isActive: true,
            deletedAt: null,
        }).select("_id workflow status beneficiarySBU requestingSbu").lean();
        if (!resource) {
            throw new Error("Workflow resource not found in this company");
        }
        if (resource.workflow && String(resource.workflow) !== String(workflowId)) {
            throw new Error("The selected workflow is not assigned to this memo");
        }
const existingInstance = await WorkflowRepository.findInstanceByResource(companyId, normalizedResourceType, resourceId);
        if (existingInstance) {
            if (["running", "pending", "completed"].includes(existingInstance.status)) {
                return WorkflowRepository.findInstance(existingInstance._id, companyId);
            }
            throw new Error("A workflow instance already exists for this resource");
        }
        const workflowSteps = await WorkflowRepository.findSteps(companyId, workflowId);
        const firstStep = workflowSteps[0];
        if (!firstStep) {
            throw new Error("Workflow has no active steps");
        }
        const assignments = await this.resolveStepAssignments(companyId, firstStep, resourceId);
        const approvalState = this.buildApprovalState(firstStep, assignments);
        const resolved = assignments[0] || null;
        const currentPosition = resolved?.position?._id || null;
        const currentEmployee = resolved?.employee?._id || null;
        let instance;
        try {
            instance = await WorkflowRepository.createInstance({
                company: companyId,
                workflow: workflowId,
                workflowVersion: workflow.version || 1,
                workflowSnapshot: buildWorkflowSnapshot(workflow, workflowSteps),
                resourceType: normalizedResourceType,
                resourceId,
                currentStep: firstStep._id,
                currentPosition,
                currentEmployee,
                currentApprovers: approvalState.approvers,
                currentApprovals: [],
                approvalVotes: [],
                currentApprovalMode: approvalState.mode,
                currentApprovalRequired: approvalState.required,
                currentApprovalCompletedStep: null,
                ...buildStageClock(firstStep),
                status: "running",
                startedBy: userId,
                startedAt: new Date(),
            });
        } catch (error) {
            // The unique active-resource index closes the double-submit race.
            if (error?.code === 11000) {
                const duplicate = await WorkflowRepository.findInstanceByResource(companyId, normalizedResourceType, resourceId);
                if (duplicate) return WorkflowRepository.findInstance(duplicate._id, companyId);
            }
            throw error;
        }
        await this.syncResource(companyId, normalizedResourceType, resourceId, {
            workflow: workflowId,
            workflowInstance: instance._id,
            currentStep: firstStep.order,
            currentApprover: currentEmployee,
            status: "Pending",
        });
        if (normalizedResourceType === "memo") {
            await MemoEventService.record({
                company: companyId,
                memo: resourceId,
                actor: userId,
                type: "workflow.started",
                title: "Approval workflow started",
                description: `${workflow.name} started at ${firstStep.name}.`,
                toStatus: "Pending",
                workflowStep: firstStep._id,
                metadata: {
                    workflow: workflowId,
                    workflowInstance: instance._id,
                    stepOrder: firstStep.order,
                    stepName: firstStep.name,
                    action: firstStep.action,
                },
            });
        }
        const initialRecipients = approvalState.mode === "single"
            ? (currentEmployee ? [currentEmployee] : [])
            : approvalState.approvers;
        for (const recipient of initialRecipients) {
            await this.notify({
                company: companyId,
                recipient,
                title: "Workflow action required",
                message: `${workflow.name} is waiting for your ${firstStep.action} action.`,
                link: normalizedResourceType === "memo" ? `/memos/${resourceId}` : "",
                createdBy: userId,
            });
        }
        return WorkflowRepository.findInstance(instance._id, companyId);
    }
    async authorizeCurrentEmployee(instance, userId) {
        if (!userId) {
            throw new Error("Authenticated user is required");
        }
        const parallelApprovers = (instance.currentApprovers || []).map((id) => String(id?._id || id));
        if (parallelApprovers.length) {
            if (!parallelApprovers.includes(String(userId))) {
                throw new Error("You are not authorized to perform this workflow action");
            }
            return;
        }
        if (!instance.currentEmployee) {
            throw new Error("Current workflow step has no assigned employee");
        }
        const currentEmployeeId = instance.currentEmployee._id || instance.currentEmployee;
        if (String(currentEmployeeId) !== String(userId)) {
            throw new Error("You are not authorized to perform this workflow action");
        }
    }
    async advance(companyId, instanceId, userId = null, comment = "") {
        const instance = await WorkflowRepository.findInstance(instanceId, companyId);
        if (!instance) {
            throw new Error("Workflow instance not found");
        }
        if (instance.status !== "running") {
            throw new Error(`Workflow cannot advance from status "${instance.status}"`);
        }
        if (!instance.currentStep) {
            throw new Error("Workflow instance has no current step");
        }
        await this.authorizeCurrentEmployee(instance, userId);
        if (instance.currentApprovalMode && instance.currentApprovalMode !== "single") {
            const currentStepId = instance.currentStep._id || instance.currentStep;
            const vote = await WorkflowInstance.updateOne({
                _id: instanceId,
                company: companyId,
                status: "running",
                currentStep: currentStepId,
                currentApprovers: userId,
                currentApprovals: { $ne: userId },
                currentApprovalCompletedStep: { $ne: currentStepId },
                isActive: true,
                deletedAt: null,
            }, {
                $addToSet: { currentApprovals: userId },
                $push: {
                    approvalVotes: {
                        step: currentStepId,
                        stepName: instance.currentStep.name,
                        employee: userId,
                        decision: "approve",
                        comment: String(comment || "").trim(),
                        decidedAt: new Date(),
                    },
                },
            });
            if (!vote.modifiedCount) {
                const latest = await WorkflowInstance.findOne({ _id: instanceId, company: companyId }).lean();
                if ((latest?.currentApprovals || []).some((id) => String(id) === String(userId))) {
                    throw new Error("You have already approved this workflow stage.");
                }
                if (String(latest?.currentApprovalCompletedStep || "") === String(currentStepId)) {
                    return WorkflowRepository.findInstance(instanceId, companyId);
                }
                throw new Error("Your approval could not be recorded. Refresh the workflow and try again.");
            }
            const latest = await WorkflowInstance.findOne({ _id: instanceId, company: companyId }).select("currentApprovals currentApprovalRequired currentStep").lean();
            if (instance.resourceType === "memo") {
                await MemoEventService.record({
                    company: companyId,
                    memo: instance.resourceId,
                    actor: userId,
                    type: "workflow.parallel.approval_recorded",
                    title: "Parallel approval recorded",
                    description: `An approver recorded approval for ${instance.currentStep.name} (${(latest?.currentApprovals || []).length} of ${Number(latest?.currentApprovalRequired || 1)} required).`,
                    workflowStep: currentStepId,
                    comment: comment || null,
                    metadata: {
                        workflow: instance.workflow._id,
                        workflowInstance: instance._id,
                        approvalMode: instance.currentApprovalMode,
                        approvalsReceived: (latest?.currentApprovals || []).length,
                        approvalsRequired: Number(latest?.currentApprovalRequired || 1),
                    },
                });
            }
            if ((latest?.currentApprovals || []).length < Number(latest?.currentApprovalRequired || 1)) {
                return WorkflowRepository.findInstance(instanceId, companyId);
            }
            const claim = await WorkflowInstance.updateOne({
                _id: instanceId,
                company: companyId,
                status: "running",
                currentStep: currentStepId,
                currentApprovalCompletedStep: { $ne: currentStepId },
                isActive: true,
                deletedAt: null,
            }, { $set: { currentApprovalCompletedStep: currentStepId } });
            if (!claim.modifiedCount) return WorkflowRepository.findInstance(instanceId, companyId);
        }
        const currentStep = instance.currentStep;
        const currentOrder = currentStep.order;
        const nextStep = await WorkflowRepository.findNextStep(companyId, instance.workflow._id, currentOrder);
        if (!nextStep) {
            const completedInstance = await WorkflowRepository.updateInstance(instanceId, companyId, {
                status: "completed",
                currentStep: null,
                currentPosition: null,
                currentEmployee: null,
                currentApprovers: [],
                currentApprovals: [],
                currentApprovalMode: "single",
                currentApprovalRequired: 1,
                currentApprovalCompletedStep: null,
                completedAt: new Date(),
                completedBy: userId,
            });
            const finalStatus = currentStep.action === "pay" ? "Completed" : "Approved";
            await this.syncResource(companyId, instance.resourceType, instance.resourceId, {
                status: finalStatus,
                currentStep: null,
                currentApprover: null,
                workflowInstance: instance._id,
            });
            if (instance.resourceType === "memo") {
                await MemoEventService.record({
                    company: companyId,
                    memo: instance.resourceId,
                    actor: userId,
                    type: "workflow.completed",
                    title: "Workflow completed",
                    description: `Approval workflow completed after ${currentStep.name}.`,
                    fromStatus: "Pending",
                    toStatus: finalStatus,
                    workflowStep: currentStep._id,
                    comment: comment || null,
                    metadata: {
                        workflow: instance.workflow._id,
                        workflowInstance: instance._id,
                        stepOrder: currentStep.order,
                        stepName: currentStep.name,
                        action: currentStep.action,
                    },
                });
                await this.notifyMemoOwner(companyId, instance.resourceId, "Memo workflow completed", "Your memo approval workflow has been completed.",
                    `/memos/${instance.resourceId}`);
            }
            return completedInstance;
        }
        const nextAssignments = await this.resolveStepAssignments(companyId, nextStep, instance.resourceId);
        const nextApprovalState = this.buildApprovalState(nextStep, nextAssignments);
        const resolved = nextAssignments[0] || null;
        const currentPosition = resolved?.position?._id || null;
        const currentEmployee = resolved?.employee?._id || null;
        const updatedInstance = await WorkflowRepository.updateInstance(instanceId, companyId, {
            currentStep: nextStep._id,
            currentPosition,
            currentEmployee,
            currentApprovers: nextApprovalState.approvers,
            currentApprovals: [],
            currentApprovalMode: nextApprovalState.mode,
            currentApprovalRequired: nextApprovalState.required,
            currentApprovalCompletedStep: null,
            ...buildStageClock(nextStep),
            status: "running",
        });
        await this.syncResource(companyId, instance.resourceType, instance.resourceId, {
            status: "Pending",
            currentStep: nextStep.order,
            currentApprover: currentEmployee,
            workflowInstance: instance._id,
        });
        if (instance.resourceType === "memo") {
            await MemoEventService.record({
                company: companyId,
                memo: instance.resourceId,
                actor: userId,
                type: "workflow.step.completed",
                title: `${currentStep.name} completed`,
                description: `${currentStep.name} was completed and the memo moved to ${nextStep.name}.`,
                fromStatus: "Pending",
                toStatus: "Pending",
                workflowStep: currentStep._id,
                comment: comment || null,
                metadata: {
                    workflow: instance.workflow._id,
                    workflowInstance: instance._id,
                    stepOrder: currentStep.order,
                    stepName: currentStep.name,
                    action: currentStep.action,
                },
            });
        }
        const nextRecipients = nextApprovalState.mode === "single"
            ? (currentEmployee ? [currentEmployee] : [])
            : nextApprovalState.approvers;
        for (const recipient of nextRecipients) {
            await this.notify({
                company: companyId,
                recipient,
                title: "Workflow action required",
                message: `${instance.workflow.name} is waiting for your ${nextStep.action} action.`,
                link: instance.resourceType === "memo" ? `/memos/${instance.resourceId}` : "",
                createdBy: userId,
            });
        }
        return updatedInstance;
    }
    async updateCurrentAssignment(companyId, instanceId, actorId, targetEmployeeId, reason = "", action = "reassign") {
        if (!targetEmployeeId) throw new Error("Select the employee who will receive this workflow action.");
        const instance = await WorkflowRepository.findInstance(instanceId, companyId);
        if (!instance) throw new Error("Workflow instance not found");
        if (instance.status !== "running" || !instance.currentStep) throw new Error("Only an active workflow stage can be reassigned.");
        await this.authorizeCurrentEmployee(instance, actorId);
        if (action === "delegate" && !instance.currentStep.allowDelegate) {
            throw new Error("Delegation is disabled for this workflow stage.");
        }
        const target = await Employee.findOne({
            _id: targetEmployeeId,
            company: companyId,
            active: true,
            isActive: true,
            employmentStatus: "Active",
            deletedAt: null,
        }).select("_id firstName lastName").lean();
        if (!target) throw new Error("The selected employee is not active in this company.");
        if ((instance.currentApprovers || []).length) {
            throw new Error("Delegation and reassignment must be configured per approver before using a parallel approval stage.");
        }
        const fromEmployeeId = instance.currentEmployee?._id || instance.currentEmployee;
        if (String(fromEmployeeId) === String(target._id)) throw new Error("Choose a different employee.");
        const updated = await WorkflowRepository.updateInstance(instanceId, companyId, {
            currentEmployee: target._id,
            $push: {
                assignmentHistory: {
                    action,
                    fromEmployee: fromEmployeeId,
                    toEmployee: target._id,
                    performedBy: actorId,
                    reason: String(reason || "").trim(),
                    occurredAt: new Date(),
                },
            },
        });
        await this.notify({
            company: companyId,
            recipient: target._id,
            title: action === "delegate" ? "Workflow action delegated to you" : "Workflow action reassigned to you",
            message: `${instance.workflow.name}: ${instance.currentStep.name} requires your action.`,
            link: instance.resourceType === "memo" ? `/memos/${instance.resourceId}` : "",
            createdBy: actorId,
        });
        if (instance.resourceType === "memo") {
            await MemoEventService.record({
                company: companyId,
                memo: instance.resourceId,
                actor: actorId,
                type: action === "delegate" ? "workflow.delegated" : "workflow.reassigned",
                title: action === "delegate" ? "Workflow action delegated" : "Workflow action reassigned",
                description: `${instance.currentStep.name} was assigned to ${[target.firstName, target.lastName].filter(Boolean).join(" ")}.`,
                workflowStep: instance.currentStep._id,
                comment: reason || null,
                metadata: { workflow: instance.workflow._id, workflowInstance: instance._id, toEmployee: target._id },
            });
        }
        return updated;
    }
    async delegate(companyId, instanceId, actorId, targetEmployeeId, reason = "") {
        return this.updateCurrentAssignment(companyId, instanceId, actorId, targetEmployeeId, reason, "delegate");
    }
    async reassign(companyId, instanceId, actorId, targetEmployeeId, reason = "") {
        return this.updateCurrentAssignment(companyId, instanceId, actorId, targetEmployeeId, reason, "reassign");
    }

    async reject(companyId, instanceId, userId = null, comment = "") {
        const instance = await WorkflowRepository.findInstance(instanceId, companyId);
        if (!instance) {
            throw new Error("Workflow instance not found");
        }
        if (instance.status !== "running") {
            throw new Error(`Workflow cannot be rejected from status "${instance.status}"`);
        }
        await this.authorizeCurrentEmployee(instance, userId);
        const updatedInstance = await WorkflowRepository.updateInstance(instanceId, companyId, {
            status: "rejected",
            rejectedAt: new Date(),
            rejectedBy: userId,
            currentStep: null,
            currentPosition: null,
            currentEmployee: null,
            currentApprovers: [],
            currentApprovals: [],
            currentApprovalMode: "single",
            currentApprovalRequired: 1,
            currentApprovalCompletedStep: null,
        });
        await this.syncResource(companyId, instance.resourceType, instance.resourceId, {
            status: "Rejected",
            currentStep: null,
            currentApprover: null,
            workflowInstance: instance._id,
        });
        if (instance.resourceType === "memo") {
            await MemoEventService.record({
                company: companyId,
                memo: instance.resourceId,
                actor: userId,
                type: "workflow.rejected",
                title: "Memo rejected",
                description: `${instance.currentStep?.name || "Current workflow step"} rejected the memo.`,
                fromStatus: "Pending",
                toStatus: "Rejected",
                workflowStep: instance.currentStep?._id || null,
                comment: comment || null,
                metadata: {
                    workflow: instance.workflow._id,
                    workflowInstance: instance._id
                },
            });
            await this.notifyMemoOwner(companyId, instance.resourceId, "Memo rejected", "Your memo has been rejected in the approval workflow.",
                `/memos/${instance.resourceId}`);
        }
        return updatedInstance;
    }
    async returnForCorrection(companyId, instanceId, userId = null, comment = "") {
        const reason = String(comment || "").trim();
        if (!reason) throw new Error("A correction reason is required.");
        const instance = await WorkflowRepository.findInstance(instanceId, companyId);
        if (!instance) throw new Error("Workflow instance not found");
        if (instance.status !== "running") throw new Error(`Workflow cannot be returned from status \"${instance.status}\"`);
        await this.authorizeCurrentEmployee(instance, userId);
        const returnedAt = new Date();
        const updatedInstance = await WorkflowRepository.updateInstance(instanceId, companyId, {
            status: "returned",
            returnedAt,
            returnedBy: userId,
            returnedFromStep: instance.currentStep?._id || instance.currentStep || null,
            returnReason: reason,
            currentStep: null,
            currentPosition: null,
            currentEmployee: null,
        });
        await this.syncResource(companyId, instance.resourceType, instance.resourceId, {
            status: "Returned for Correction",
            currentStep: null,
            currentApprover: null,
            workflowInstance: instance._id,
        });
        if (instance.resourceType === "memo") {
            await MemoEventService.record({
                company: companyId,
                memo: instance.resourceId,
                actor: userId,
                type: "workflow.returned_for_correction",
                title: "Memo returned for correction",
                description: `${instance.currentStep?.name || "Current workflow step"} returned the memo to its requester for correction.`,
                fromStatus: "Pending",
                toStatus: "Returned for Correction",
                workflowStep: instance.currentStep?._id || null,
                comment: reason,
                metadata: { workflow: instance.workflow._id, workflowInstance: instance._id },
            });
            await this.notifyMemoOwner(companyId, instance.resourceId, "Memo returned for correction", reason, `/memos/${instance.resourceId}`);
        }
        return updatedInstance;
    }
    async cancel(companyId, instanceId, userId = null, comment = "") {
        const instance = await WorkflowRepository.findInstance(instanceId, companyId);
        if (!instance) {
            throw new Error("Workflow instance not found");
        }
        if (instance.status !== "running") {
            throw new Error(`Workflow cannot be cancelled from status "${instance.status}"`);
        }
        await this.authorizeCurrentEmployee(instance, userId);
        const updatedInstance = await WorkflowRepository.updateInstance(instanceId, companyId, {
            status: "cancelled",
            cancelledAt: new Date(),
            cancelledBy: userId,
            currentStep: null,
            currentPosition: null,
            currentEmployee: null,
        });
        await this.syncResource(companyId, instance.resourceType, instance.resourceId, {
            status: "Cancelled",
            currentStep: null,
            currentApprover: null,
            workflowInstance: instance._id,
        });
        if (instance.resourceType === "memo") {
            await MemoEventService.record({
                company: companyId,
                memo: instance.resourceId,
                actor: userId,
                type: "workflow.cancelled",
                title: "Workflow cancelled",
                description: "The memo approval workflow was cancelled.",
                fromStatus: "Pending",
                toStatus: "Cancelled",
                workflowStep: instance.currentStep?._id || null,
                comment: comment || null,
                metadata: {
                    workflow: instance.workflow._id,
                    workflowInstance: instance._id
                },
            });
            await this.notifyMemoOwner(companyId, instance.resourceId, "Workflow cancelled", "The workflow for your memo has been cancelled.",
                `/memos/${instance.resourceId}`);
        }
        return updatedInstance;
    }
    async resubmit({ companyId, instanceId, employeeId, comment = "" }) {
        const oldInstance = await WorkflowInstance.findOne({
            _id: instanceId, company: companyId, isActive: true, deletedAt: null,
        });
        if (!oldInstance) throw new Error("Workflow instance not found");
        if (!["rejected", "returned"].includes(oldInstance.status)) {
            throw new Error("Only rejected or returned workflow instances can be resubmitted");
        }
        if (oldInstance.resourceType !== "memo") throw new Error("Only memo workflows can currently be resubmitted");
        const memo = await Memo.findOne({
            _id: oldInstance.resourceId, company: companyId, isActive: true, deletedAt: null,
        }).select("_id createdBy beneficiarySBU requestingSbu").lean();
        if (!memo) throw new Error("Memo not found in this company");
        if (String(memo.createdBy) !== String(employeeId)) {
            throw new Error("Only the employee who submitted this memo can resubmit it after correction.");
        }
        const workflow = await WorkflowRepository.findById(oldInstance.workflow, companyId);
        if (!workflow || !workflow.active) throw new Error("The memo's workflow is no longer active. Ask an administrator to review its configuration.");
        const workflowSteps = await WorkflowRepository.findSteps(companyId, workflow._id);
        const firstStep = workflowSteps[0];
        if (!firstStep) throw new Error("Workflow has no active starting step");
        const assignments = await this.resolveStepAssignments(companyId, firstStep, oldInstance.resourceId);
        const approvalState = this.buildApprovalState(firstStep, assignments);
        const resolved = assignments[0] || null;
        const currentPosition = resolved?.position?._id || null;
        const currentEmployee = resolved?.employee?._id || null;
        let newInstance;
        try {
            newInstance = await WorkflowInstance.create({
                company: oldInstance.company,
                workflow: oldInstance.workflow,
                workflowVersion: workflow.version || 1,
                workflowSnapshot: buildWorkflowSnapshot(workflow, workflowSteps),
                resourceType: oldInstance.resourceType,
                resourceId: oldInstance.resourceId,
                currentStep: firstStep._id,
                currentPosition,
                currentEmployee,
                currentApprovers: approvalState.approvers,
                currentApprovals: [],
                approvalVotes: [],
                currentApprovalMode: approvalState.mode,
                currentApprovalRequired: approvalState.required,
                currentApprovalCompletedStep: null,
                ...buildStageClock(firstStep),
                status: "running",
                startedBy: employeeId,
                startedAt: new Date(),
            });
        } catch (error) {
            if (error?.code === 11000) {
                const activeInstance = await WorkflowRepository.findInstanceByResource(companyId, oldInstance.resourceType, oldInstance.resourceId);
                if (activeInstance) return WorkflowRepository.findInstance(activeInstance._id, companyId);
            }
            throw error;
        }
        await this.syncResource(oldInstance.company, "memo", oldInstance.resourceId, {
            workflow: oldInstance.workflow, workflowInstance: newInstance._id,
            currentStep: firstStep.order, currentApprover: currentEmployee, status: "Pending",
        });
        await MemoEventService.record({
            company: oldInstance.company, memo: oldInstance.resourceId, actor: employeeId,
            type: "workflow.resubmitted", title: "Workflow resubmitted",
            description: `The corrected memo was resubmitted to ${firstStep.name}.`,
            fromStatus: oldInstance.status === "returned" ? "Returned for Correction" : "Rejected",
            toStatus: "Pending", workflowStep: firstStep._id, comment: comment || null,
            metadata: { workflow: oldInstance.workflow, previousWorkflowInstance: oldInstance._id, workflowInstance: newInstance._id, stepOrder: firstStep.order, stepName: firstStep.name },
        });
        const resubmitRecipients = approvalState.mode === "single"
            ? (currentEmployee ? [currentEmployee] : [])
            : approvalState.approvers;
        for (const recipient of resubmitRecipients) {
            await this.notify({
                company: oldInstance.company, recipient,
                title: "Workflow resubmitted", message: "A corrected memo has been resubmitted and requires action.",
                link: `/memos/${oldInstance.resourceId}`, createdBy: employeeId,
            });
        }
        return WorkflowRepository.findInstance(newInstance._id, oldInstance.company);
    }
    async syncResource(companyId, resourceType, resourceId, data) {
        if (resourceType === "memo") {
            const memo = await Memo.findOneAndUpdate({
                _id: resourceId,
                company: companyId,
                isActive: true,
            }, data, {
                new: true,
                runValidators: true,
            });
            if (memo && data.status === "Approved") {
                await Bill.updateMany({ company: companyId, memo: memo._id, approvalStatus: "pending", isActive: true }, { $set: { approvalStatus: "approved" }, $push: { auditHistory: { action: "approval_completed", actor: "workflow-engine" } } });
            } else if (memo && data.status === "Rejected") {
                await Bill.updateMany({ company: companyId, memo: memo._id, approvalStatus: "pending", isActive: true }, { $set: { approvalStatus: "rejected" }, $push: { auditHistory: { action: "approval_rejected", actor: "workflow-engine" } } });
            }
            return memo;
        }
        throw new Error(`Unsupported workflow resource type: ${resourceType}`);
    }
}
export default new WorkflowEngine();
