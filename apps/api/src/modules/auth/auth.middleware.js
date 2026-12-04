import Employee from "../employee/employee.model.js";
import { verifyToken } from "./jwt.js";
import UserSession from "./session.model.js";
function sameId(left, right) {
    return left != null && right != null && String(left) === String(right);
}
export default async function authenticate(req, res, next) {
    try {
        const header = req.headers.authorization;
        if (!header?.startsWith("Bearer ")) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }
        const token = header.slice("Bearer ".length).trim();
        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }
        const payload = verifyToken(token);
        if (!payload?.id || !payload?.company) {
            return res.status(401).json({
                success: false,
                message: "Invalid token",
            });
        }
        // A valid JWT is not enough: reload the employee and current tenant state
        // so deactivated accounts and stale company/role claims stop working.
        const employee = await Employee.findOne({
            _id: payload.id,
            company: payload.company,
            active: true,
            loginEnabled: { $ne: false },
            employmentStatus: "Active",
            isActive: true,
            deletedAt: null,
        })
            .populate("company", "name code settings isActive deletedAt")
            .populate("role")
            .select("company role active loginEnabled employmentStatus isActive deletedAt");
        if (!employee ||
            !employee.company ||
            employee.company.isActive !== true ||
            employee.company.deletedAt != null) {
            return res.status(401).json({
                success: false,
                message: "Session is no longer valid",
            });
        }
        // Roles are tenant-owned. A stale or incorrectly assigned role from a
        // different company must never grant access to this employee.
        if (employee.role &&
            (!sameId(employee.role.company, employee.company._id) ||
                employee.role.isActive !== true ||
                employee.role.deletedAt != null)) {
            return res.status(403).json({
                success: false,
                message: "Employee role is invalid for this company",
            });
        }
        if (!payload.sid) {
            return res.status(401).json({ success: false, message: "Please sign in again to start a secure session." });
        }
        const session = await UserSession.findOne({ tokenId: payload.sid, employee: employee._id, company: employee.company._id, revokedAt: null }).lean();
        if (!session) return res.status(401).json({ success: false, message: "Session expired. Please sign in again." });
        const security = employee.company.settings?.security || {};
        const idleEnabled = security.idleTimeoutEnabled !== false;
        const idleMinutes = Math.min(480, Math.max(5, Number(security.idleTimeoutMinutes) || 30));
        const now = new Date();
        if (idleEnabled && now.getTime() - new Date(session.lastActivityAt).getTime() > idleMinutes * 60 * 1000) {
            await UserSession.updateOne({ _id: session._id }, { $set: { revokedAt: now } });
            return res.status(401).json({ success: false, message: "Your session expired due to inactivity. Please sign in again." });
        }
        if (now.getTime() - new Date(session.lastActivityAt).getTime() > 60 * 1000) {
            await UserSession.updateOne({ _id: session._id, lastActivityAt: session.lastActivityAt }, { $set: { lastActivityAt: now, expiresAt: new Date(now.getTime() + (idleEnabled ? idleMinutes : 60 * 24 * 30) * 60 * 1000) } });
        }
        req.user = {
            ...payload,
            id: String(employee._id),
            company: String(employee.company._id),
            role: employee.role ? String(employee.role._id) : null,
        };
        return next();
    }
    catch (error) {
        if (error?.name === "JsonWebTokenError" || error?.name === "TokenExpiredError") {
            return res.status(401).json({
                success: false,
                message: "Invalid token",
            });
        }
        return next(error);
    }
}
