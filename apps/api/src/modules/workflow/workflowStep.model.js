import mongoose from "mongoose";
import BaseSchema from "../../database/BaseSchema.js";
const workflowStepSchema = new mongoose.Schema({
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
    order: {
        type: Number,
        required: true,
        min: 1,
    },
    name: {
        type: String,
        required: true,
        trim: true,
    },
    action: {
        type: String,
        enum: [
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
        ],
        required: true,
    },
    position: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Position",
        default: null,
    },
    // Optional additional positions participating in the same approval stage.
    // The legacy `position` field remains the primary approver for compatibility.
    approverPositions: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "Position",
    }],
    approvalMode: {
        type: String,
        enum: ["single", "all", "any", "quorum"],
        default: "single",
    },
    quorumCount: {
        type: Number,
        min: 1,
        default: 1,
    },
    // Optional stage-level service target. Zero or null means no SLA timer.
    slaHours: {
        type: Number,
        min: 0,
        max: 8760,
        default: null,
    },
    // Escalation thresholds are measured from the time this stage becomes active.
    escalationRules: [{
        afterHours: {
            type: Number,
            required: true,
            min: 0.25,
            max: 8760,
        },
        position: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Position",
            required: true,
        },
        message: {
            type: String,
            trim: true,
            maxlength: 500,
            default: "Workflow stage requires attention.",
        },
    }],
    assignmentRule: {
        type: String,
        enum: ["fixed_position", "beneficiary_sbu_head"],
        default: "fixed_position",
    },
    required: {
        type: Boolean,
        default: true,
    },
    allowDelegate: {
        type: Boolean,
        default: false,
    },
    ...BaseSchema,
}, {
    timestamps: true,
});
workflowStepSchema.index({
    company: 1,
    workflow: 1,
    order: 1
}, { unique: true });
export default mongoose.model("WorkflowStep", workflowStepSchema);
