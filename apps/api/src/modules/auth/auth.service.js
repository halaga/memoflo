import AuthRepository from "./auth.repository.js";
import { generateToken } from "./jwt.js";
import { comparePassword } from "./password.js";
import UserSession from "./session.model.js";
import crypto from "crypto";
function createError(message, status = 400) {
    const error = new Error(message);
    error.status = status;
    return error;
}
class AuthService {
    async login(email, password, companySlug = null) {
        const normalizedEmail = String(email || "")
            .trim()
            .toLowerCase();
        if (!normalizedEmail || !password) {
            throw createError("Email and password are required.", 400);
        }
        const employee = await AuthRepository.findByEmail(normalizedEmail, companySlug);
        if (!employee) {
            throw createError("Invalid credentials", 401);
        }
        const validPassword = await comparePassword(password, employee.password);
        if (!validPassword) {
            throw createError("Invalid credentials", 401);
        }
        if (!employee.active ||
            employee.loginEnabled === false ||
            employee.employmentStatus !== "Active") {
            throw createError("This employee account is inactive", 403);
        }
        await AuthRepository.updateLastLogin(employee._id, employee.company?._id);
        const tokenId = crypto.randomUUID();
        const security = employee.company?.settings?.security || {};
        const idleEnabled = security.idleTimeoutEnabled !== false;
        const idleMinutes = Math.min(480, Math.max(5, Number(security.idleTimeoutMinutes) || 30));
        await UserSession.create({
            employee: employee._id,
            company: employee.company?._id,
            tokenId,
            lastActivityAt: new Date(),
            expiresAt: new Date(Date.now() + (idleEnabled ? idleMinutes : 60 * 24 * 30) * 60 * 1000),
        });
        const token = generateToken({
            id: employee._id,
            company: employee.company?._id,
            role: employee.role?._id,
            sid: tokenId,
        });
        const employeeObject = employee.toObject();
        delete employeeObject.password;
        return {
            success: true,
            token,
            employee: employeeObject,
        };
    }
    async logout(sessionId, employeeId, companyId) {
        if (sessionId) await UserSession.updateOne({ tokenId: sessionId, employee: employeeId, company: companyId, revokedAt: null }, { $set: { revokedAt: new Date() } });
        return { success: true };
    }
    async me(id, companyId = null) {
        if (!companyId)
            throw createError("Session is no longer valid", 401);
        const employee = await AuthRepository.findById(id, companyId);
        if (!employee) {
            throw createError("Session is no longer valid", 401);
        }
        if (companyId &&
            employee.company?._id?.toString() !== companyId.toString()) {
            throw createError("Session is no longer valid", 401);
        }
        if (!employee.active ||
            employee.loginEnabled === false ||
            employee.employmentStatus !== "Active") {
            throw createError("This employee account is inactive", 403);
        }
        return employee;
    }
}
export default new AuthService();
