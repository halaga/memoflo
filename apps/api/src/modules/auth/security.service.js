import Company from "../company/company.model.js";
import Employee from "../employee/employee.model.js";
import UserSession from "./session.model.js";
import { comparePassword, hashPassword } from "./password.js";

const DEFAULT_SECURITY = { idleTimeoutEnabled: true, idleTimeoutMinutes: 30, passwordMinLength: 10, requireStrongPasswords: true };
function fail(message, status = 400) { const error = new Error(message); error.status = status; return error; }

class SecurityService {
    async getSettings(companyId) {
        const company = await Company.findOne({ _id: companyId, isActive: true, deletedAt: null }).select("settings").lean();
        if (!company) throw fail("Company not found", 404);
        return { ...DEFAULT_SECURITY, ...(company.settings?.security || {}) };
    }
    async updateSettings(companyId, input = {}) {
        const current = await this.getSettings(companyId);
        const next = { ...current };
        if (input.idleTimeoutEnabled !== undefined) next.idleTimeoutEnabled = Boolean(input.idleTimeoutEnabled);
        if (input.idleTimeoutMinutes !== undefined) {
            const minutes = Number(input.idleTimeoutMinutes);
            if (!Number.isInteger(minutes) || minutes < 5 || minutes > 480) throw fail("Idle timeout must be between 5 and 480 minutes.");
            next.idleTimeoutMinutes = minutes;
        }
        if (input.requireStrongPasswords !== undefined) next.requireStrongPasswords = Boolean(input.requireStrongPasswords);
        if (input.passwordMinLength !== undefined) {
            const length = Number(input.passwordMinLength);
            if (!Number.isInteger(length) || length < 8 || length > 32) throw fail("Minimum password length must be between 8 and 32.");
            next.passwordMinLength = length;
        }
        await Company.updateOne({ _id: companyId, isActive: true, deletedAt: null }, { $set: { "settings.security": next } });
        return next;
    }
    async changePassword({ employeeId, companyId, currentPassword, newPassword, confirmation, currentSessionId }) {
        if (typeof newPassword !== "string" || newPassword !== confirmation) throw fail("New password and confirmation must match.");
        const settings = await this.getSettings(companyId);
        if (newPassword.length < settings.passwordMinLength || newPassword.length > 128) throw fail(`Password must contain between ${settings.passwordMinLength} and 128 characters.`);
        if (settings.requireStrongPasswords && (!/[a-z]/.test(newPassword) || !/[A-Z]/.test(newPassword) || !/[0-9]/.test(newPassword) || !/[^A-Za-z0-9]/.test(newPassword))) throw fail("Use uppercase, lowercase, a number and a special character.");
        const employee = await Employee.findOne({ _id: employeeId, company: companyId, active: true, deletedAt: null }).select("+password");
        if (!employee || !(await comparePassword(currentPassword || "", employee.password))) throw fail("Current password is incorrect.", 401);
        employee.password = await hashPassword(newPassword);
        await employee.save();
        await UserSession.updateMany({ employee: employeeId, company: companyId, tokenId: { $ne: currentSessionId }, revokedAt: null }, { $set: { revokedAt: new Date() } });
        return { success: true, message: "Password changed. Other active sessions have been signed out." };
    }
}
export default new SecurityService();
