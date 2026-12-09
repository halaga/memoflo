import Employee from "../employee/employee.model.js";
import PermissionService from "../auth/permission.service.js";
import BusinessServiceService from "./businessService.service.js";
async function employeeIdentity(req) {
    const employee = await Employee.findOne({
        _id: req.user.id,
        company: req.user.company,
        active: true,
        deletedAt: null,
    })
        .populate("role")
        .populate("position")
        .select("role position");
    const role = employee?.role || {};
    const position = employee?.position || {};
    return [role.name, role.code, position.title, position.name, position.code]
        .filter(Boolean)
        .map((value) => String(value).trim().toLowerCase());
}

async function assertServiceAccess(req, businessService, permissions = null) {
    // IT Support is an employee-facing service, not an administration feature.
    // Every active tenant employee may log and follow their own tickets.
    if (String(businessService?.slug || "").toLowerCase() === "it-support") {
        return;
    }

    const required = businessService.requiredPermissions?.length
        ? businessService.requiredPermissions
        : businessService.slug === "it-request"
            ? ["memos.create"]
            : [];
    const employeePermissions =
        permissions ||
        (await PermissionService.getEmployeePermissions(
            req.user.id,
            req.user.company,
        ));

    if (
        required.length &&
        !employeePermissions.includes("*") &&
        !required.every((permission) => employeePermissions.includes(permission))
    ) {
        const error = new Error(
            "You do not have permission to access this service.",
        );
        error.statusCode = 403;
        throw error;
    }

    const audiences = (businessService.audienceGroups || [])
        .map((value) => String(value).trim().toLowerCase())
        .filter(Boolean);

    if (audiences.length) {
        const identity = await employeeIdentity(req);
        if (!audiences.some((audience) => identity.includes(audience))) {
            const error = new Error(
                "This service is not available to your assigned role or position.",
            );
            error.statusCode = 403;
            throw error;
        }
    }
}

class BusinessServiceController {
    async create(req, res, next) {
        try {
            const businessService = await BusinessServiceService.createBusinessService(req.user.company, req.body);
            res.status(201).json({
                success: true,
                data: businessService,
            });
        }
        catch (err) {
            next(err);
        }
    }
    async list(req, res, next) {
        try {
            const [businessServices, permissions] = await Promise.all([
                BusinessServiceService.listBusinessServices(req.user.company),
                PermissionService.getEmployeePermissions(req.user.id, req.user.company),
            ]);
            const identity = await employeeIdentity(req);
            const visibleServices = businessServices.filter((service) => {
                // Keep the ticket workspace available to every authenticated
                // employee; role restrictions apply to administrative services.
                if (String(service.slug || "").toLowerCase() === "it-support") return true;

                const required = service.requiredPermissions?.length
                    ? service.requiredPermissions
                    : service.slug === "it-request" ? ["memos.create"] : [];
                const permitted = !required.length || permissions.includes("*") ||
                    required.every((permission) => permissions.includes(permission));
                const audiences = (service.audienceGroups || [])
                    .map((value) => String(value).trim().toLowerCase()).filter(Boolean);
                return permitted && (!audiences.length || audiences.some((audience) => identity.includes(audience)));
            });
            res.json({ success: true, data: visibleServices });
        }
        catch (err) {
            next(err);
        }
    }
    async listAdmin(req, res, next) {
        try {
            const businessServices = await BusinessServiceService.listBusinessServicesForAdmin(req.user.company);
            res.json({ success: true, data: businessServices });
        } catch (err) { next(err); }
    }
    async show(req, res, next) {
        try {
            const businessService = await BusinessServiceService.getBusinessService(req.user.company, req.params.id);
            await assertServiceAccess(req, businessService);
            res.json({
                success: true,
                data: businessService,
            });
        }
        catch (err) {
            next(err);
        }
    }
    async showBySlug(req, res, next) {
        try {
const businessService = await BusinessServiceService.getBusinessServiceBySlug(req.user.company, req.params.slug);
            await assertServiceAccess(req, businessService);
            res.json({
                success: true,
                data: businessService,
            });
        }
        catch (err) {
            next(err);
        }
    }
    async update(req, res, next) {
        try {
            const businessService = await BusinessServiceService.updateBusinessService(req.user.company, req.params.id,
                req.body);
            res.json({
                success: true,
                data: businessService,
            });
        }
        catch (err) {
            next(err);
        }
    }
    async remove(req, res, next) {
        try {
const businessService = await BusinessServiceService.deleteBusinessService(req.user.company, req.params.id);
            res.json({
                success: true,
                data: businessService,
            });
        }
        catch (err) {
            next(err);
        }
    }
}
export default new BusinessServiceController();
