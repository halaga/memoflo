import mongoose from "mongoose";
import BaseSchema from "../../database/BaseSchema.js";
const workflowInstanceSchema = new mongoose.Schema({
    company: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Company",
        required: true,
        index: true,
    },
    workflow: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Workflow",
        required: true,
        index: true,
    },
    workflowVersion: {
        type: Number,
        default: 1,
        min: 1,
        immutable: true,
    },
    // Immutable copy of the definition used when this run began. Historical
    // instances remain readable even after the live template is edited.
    workflowSnapshot: {
        type: mongoose.Schema.Types.Mixed,
        default: null,
        immutable: true,
    },
    resourceType: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
    },
    resourceId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        index: true,
    },
    currentStep: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "WorkflowStep",
        default: null,
    },
    currentPosition: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Position",
        default: null,
    },
    currentEmployee: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Employee",
        default: null,
    },
    // Runtime approval roster for the current stage. Votes are employee IDs,
    // making duplicate submissions easy to prevent atomically.
    currentApprovers: [{ type: mongoose.Schema.Types.ObjectId, ref: "Employee" }],
    currentApprovals: [{ type: mongoose.Schema.Types.ObjectId, ref: "Employee" }],
    approvalVotes: [{
        step: { type: mongoose.Schema.Types.ObjectId, ref: "WorkflowStep", required: true },
        stepName: { type: String, trim: true, default: "" },
        employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
        decision: { type: String, enum: ["approve"], default: "approve" },
        comment: { type: String, trim: true, maxlength: 4000, default: "" },
        decidedAt: { type: Date, default: Date.now },
    }],
    currentApprovalMode: {
        type: String,
        enum: ["single", "all", "any", "quorum"],
        default: "single",
    },
    currentApprovalRequired: { type: Number, min: 1, default: 1 },
    currentApprovalCompletedStep: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "WorkflowStep",
        default: null,
    },
    // Runtime clock for the active stage. These values are reset on every transition.
    currentStepStartedAt: {
        type: Date,
        default: null,
        index: true,
    },
    currentStepDueAt: {
        type: Date,
        default: null,
        index: true,
    },
    currentStepNextEscalationAt: {
        type: Date,
        default: null,
        index: true,
    },
    slaBreachedAt: {
        type: Date,
        default: null,
    },
    // Keys use "<stepId>:<ruleIndex>" to make escalation delivery idempotent.
    escalationsSent: {
        type: [String],
        default: [],
    },
    status: {
        type: String,
        enum: [
            "pending",
            "running",
            "completed",
            "rejected",
            "returned",
            "cancelled",
        ],
        default: "pending",
        index: true,
    },
    startedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Employee",
        default: null,
    },
    startedAt: {
        type: Date,
        default: null,
    },
    completedAt: {
        type: Date,
        default: null,
    },
    completedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Employee",
        default: null,
    },
    rejectedAt: {
        type: Date,
        default: null,
    },
    rejectedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Employee",
        default: null,
    },
    returnedAt: { type: Date, default: null },
    returnedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", default: null },
    returnedFromStep: { type: mongoose.Schema.Types.ObjectId, ref: "WorkflowStep", default: null },
    returnReason: { type: String, trim: true, maxlength: 4000, default: "" },
    cancelledAt: {
        type: Date,
        default: null,
    },
    cancelledBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Employee",
        default: null,
    },
    assignmentHistory: [{
        action: { type: String, enum: ["delegate", "reassign"], required: true },
        fromEmployee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
        toEmployee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
        performedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
        reason: { type: String, default: "", trim: true, maxlength: 1000 },
        occurredAt: { type: Date, default: Date.now },
    }],
    ...BaseSchema,
}, {
    timestamps: true,
});
// Only one pending/running instance may exist for a resource in a tenant.
// Rejected/cancelled history can coexist with a later resubmission.
workflowInstanceSchema.index(
    { company: 1, resourceType: 1, resourceId: 1 },
    {
        unique: true,
        name: "active_workflow_resource_unique",
        partialFilterExpression: {
            status: { $in: ["pending", "running"] },
            isActive: true,
            deletedAt: null,
        },
    },
);
export default mongoose.model("WorkflowInstance", workflowInstanceSchema);
