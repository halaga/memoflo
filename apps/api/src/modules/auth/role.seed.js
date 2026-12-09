import Role from "./role.model.js";
import Permission from "./permission.model.js";
import Employee from "../employee/employee.model.js";
const permissions = [
    {
        name: "administration.view",
        module: "administration",
        action: "view",
        description: "Open the company administration control centre",
    },
    {
        name: "audit.view",
        module: "audit",
        action: "view",
        description: "View the company audit trail",
    },
    {
        name: "company.modules.update",
        module: "company",
        action: "modules.update",
        description: "Enable or disable company modules",
    },
    {
        name: "company.branding.update",
        module: "company",
        action: "branding.update",
        description: "Customize company tenant branding"
    },
    {
        name: "announcements.manage",
        module: "announcements",
        action: "manage",
        description: "Manage company announcements"
    },
    {
        name: "notifications.view",
        module: "notifications",
        action: "view",
        description: "View notifications"
    },
    {
        name: "notifications.update",
        module: "notifications",
        action: "update",
        description: "Mark notifications as read"
    },
    {
        name: "inventory.view",
        module: "inventory",
        action: "view",
        description: "View company inventory records"
    },
    {
        name: "inventory.create",
        module: "inventory",
        action: "create",
        description: "Create inventory records"
    },
    {
        name: "inventory.update",
        module: "inventory",
        action: "update",
        description: "Update inventory records and custody"
    },
    {
        name: "inventory.delete",
        module: "inventory",
        action: "delete",
        description: "Retire inventory records"
    },
    {
        name: "roles.view",
        module: "roles",
        action: "view",
        description: "View roles and permissions",
    },
    {
        name: "roles.create",
        module: "roles",
        action: "create",
        description: "Create roles",
    },
    {
        name: "roles.update",
        module: "roles",
        action: "update",
        description: "Update roles",
    },
    {
        name: "roles.delete",
        module: "roles",
        action: "delete",
        description: "Delete roles",
    },
    {
        name: "employees.view",
        module: "employees",
        action: "view",
        description: "View employees",
    },
    {
        name: "employees.create",
        module: "employees",
        action: "create",
        description: "Create employees",
    },
    {
        name: "employees.update",
        module: "employees",
        action: "update",
        description: "Update employees",
    },
    {
        name: "employees.delete",
        module: "employees",
        action: "delete",
        description: "Deactivate employees",
    },
    {
        name: "it-support.view",
        module: "it-support",
        action: "view",
        description: "Access IT support tickets and troubleshooting guides",
    },
    {
        name: "it-support.manage",
        module: "it-support",
        action: "manage",
        description: "Manage IT support tickets and maintenance operations",
    },
    {
        name: "memos.view",
        module: "memos",
        action: "view",
        description: "View memos",
    },
    {
        name: "memos.create",
        module: "memos",
        action: "create",
        description: "Create memos",
    },
    {
        name: "memos.update",
        module: "memos",
        action: "update",
        description: "Update memos",
    },
    {
        name: "memos.delete",
        module: "memos",
        action: "delete",
        description: "Delete memos",
    },
    {
        name: "memos.approve",
        module: "memos",
        action: "approve",
        description: "Approve memos",
    },
    {
        name: "workflow.view",
        module: "workflow",
        action: "view",
        description: "View workflows",
    },
    {
        name: "workflow.create",
        module: "workflow",
        action: "create",
        description: "Create workflows",
    },
    {
        name: "workflow.update",
        module: "workflow",
        action: "update",
        description: "Update workflows",
    },
    {
        name: "workflow.delete",
        module: "workflow",
        action: "delete",
        description: "Delete workflows",
    },
    {
        name: "workflow.execute",
        module: "workflow",
        action: "execute",
        description: "Execute workflow actions",
    },
    {
        name: "leave.view",
        module: "leave",
        action: "view",
        description: "View leave requests and balances"
    },
    {
        name: "leave.create",
        module: "leave",
        action: "create",
        description: "Submit leave requests"
    },
    {
        name: "leave.approve",
        module: "leave",
        action: "approve",
        description: "Approve or reject leave requests"
    },
    {
        name: "leave.manage",
        module: "leave",
        action: "manage",
        description: "Manage leave types and balances"
    },
    {
        name: "procurement.view",
        module: "procurement",
        action: "view",
        description: "View procurement requests"
    },
    {
        name: "procurement.create",
        module: "procurement",
        action: "create",
        description: "Create procurement requests"
    },
    {
        name: "procurement.dispatch",
        module: "procurement",
        action: "dispatch",
        description: "Dispatch procurement requests from Administration"
    },
    {
        name: "procurement.evaluate",
        module: "procurement",
        action: "evaluate",
        description: "Evaluate procurement requests through ICC"
    },
    {
        name: "procurement.finance",
        module: "procurement",
        action: "finance",
        description: "Approve and pay procurement requests as SBU Finance"
    },
    {
        name: "procurement.approve",
        module: "procurement",
        action: "approve",
        description: "Approve procurement requests as CEO"
    },
    {
        name: "procurement.manage",
        module: "procurement",
        action: "manage",
        description: "Manage procurement administration"
    },
    {
        name: "business-services.view",
        module: "business-services",
        action: "view",
        description: "View business services",
    },
    {
        name: "business-services.create",
        module: "business-services",
        action: "create",
        description: "Create business services",
    },
    {
        name: "business-services.update",
        module: "business-services",
        action: "update",
        description: "Update business services",
    },
    {
        name: "business-services.delete",
        module: "business-services",
        action: "delete",
        description: "Delete business services",
    },
    { name: "finance.view", module: "finance", action: "view", description: "View bills and payment records" },
    { name: "finance.bills.create", module: "finance", action: "bills.create", description: "Create and manage bill register entries" },
    { name: "finance.payments.process", module: "finance", action: "payments.process", description: "Record actual payments against approved bills" },
    { name: "finance.payments.verify", module: "finance", action: "payments.verify", description: "Verify recorded payment evidence" },
    { name: "finance.payments.reconcile", module: "finance", action: "payments.reconcile", description: "Reconcile verified payments" },
];
const systemRoles = [
    {
        name: "Company Administrator",
        code: "COMPANY_ADMIN",
        level: 100,
        description: "Full administrative access to the MemoFlo company tenant.",
        permissions: permissions.map((permission) => permission.name),
    },
    {
        name: "IT Staff",
        code: "IT_STAFF",
        level: 20,
        description: "IT employee access to MemoFlo operational modules.",
        permissions: [
            "employees.view",
            "memos.view",
            "memos.create",
            "memos.update",
            "workflow.view",
            "workflow.execute",
            "business-services.view",
            "leave.view",
            "leave.create",
            "procurement.view",
            "procurement.create",
            "notifications.view",
            "notifications.update",
            "inventory.view",
            "inventory.create",
            "inventory.update",
            "it-support.view",
            "it-support.manage",
        ],
    },
    {
        name: "Finance Officer",
        code: "FINANCE_OFFICER",
        level: 40,
        description: "Processes approved bills and performs payment verification and reconciliation.",
        permissions: ["finance.view", "finance.payments.process", "finance.payments.verify", "finance.payments.reconcile", "memos.view", "notifications.view", "notifications.update"],
    },
    {
        name: "Employee",
        code: "EMPLOYEE",
        level: 10,
        description: "Standard employee access.",
        permissions: [
            "memos.view",
            "memos.create",
            "memos.update",
            "it-support.view",
            "workflow.view",
            "business-services.view",
            "leave.view",
            "leave.create",
            "procurement.view",
            "procurement.create",
            "notifications.view",
            "notifications.update",
        ],
    },
];
export async function seedRoles(company) {
    await Promise.all(permissions.map((permission) => Permission.updateOne({ name: permission.name }, { $set: permission },
        { upsert: true })));
    for (const role of systemRoles) {
        await Role.updateOne({
            company: company._id,
            code: role.code,
        }, {
            $set: {
                company: company._id,
                name: role.name,
                code: role.code,
                level: role.level,
                description: role.description,
                permissions: role.permissions,
                isSystem: true,
            },
        }, { upsert: true });
    }
    const itRole = await Role.findOne({
        company: company._id,
        code: "IT_STAFF",
    });
    // SYSTEM_ADMIN was historically seeded inside each company even though
    // platform administration must never be represented by a tenant role.
    // Migrate legacy tenant assignments to the company-scoped administrator.
    const legacySystemRole = await Role.findOne({
        company: company._id,
        code: "SYSTEM_ADMIN",
        deletedAt: null,
    });
    const adminRole = await Role.findOne({
        company: company._id,
        code: "COMPANY_ADMIN",
        deletedAt: null,
    });
    if (legacySystemRole) {
        if (adminRole) {
await Employee.updateMany({
    company: company._id,
    role: legacySystemRole._id
}, { $set: { role: adminRole._id } });
        }
        await legacySystemRole.updateOne({
            $set: {
                deletedAt: new Date(),
                isActive: false
            },
        });
    }
    if (itRole) {
await Employee.updateOne({
    company: company._id,
    email: "melvin@memoflo.com"
}, { $set: { role: itRole._id } });
    }
    if (adminRole) {
await Employee.updateOne({
    company: company._id,
    email: "admin@memoflo.com"
}, { $set: { role: adminRole._id } });
    }
    console.log(`Seeded ${permissions.length} permissions`);
    console.log(`Seeded ${systemRoles.length} company role sets`);
}


/** Adds the Finance Officer role and permissions to a single tenant. */
export async function seedFinanceRole(company) {
    const financePermissions = [
        { name: "finance.view", module: "finance", action: "view", description: "View bills and payment records" },
        { name: "finance.bills.create", module: "finance", action: "bills.create", description: "Create and manage bill register entries" },
        { name: "finance.payments.process", module: "finance", action: "payments.process", description: "Record actual payments against approved bills" },
        { name: "finance.payments.verify", module: "finance", action: "payments.verify", description: "Verify recorded payment evidence" },
        { name: "finance.payments.reconcile", module: "finance", action: "payments.reconcile", description: "Reconcile verified payments" },
    ];
    await Promise.all(financePermissions.map((permission) => Permission.updateOne({ name: permission.name }, { $set: permission }, { upsert: true })));
    const names = financePermissions.map((permission) => permission.name);
    await Role.updateOne({ company: company._id, code: "COMPANY_ADMIN", isActive: true }, { $addToSet: { permissions: { $each: names } } });
    await Role.updateOne({ company: company._id, code: "FINANCE_OFFICER" }, { $set: { company: company._id, name: "Finance Officer", code: "FINANCE_OFFICER", level: 40, description: "Processes approved bills and performs payment verification and reconciliation.", permissions: ["finance.view", "finance.payments.process", "finance.payments.verify", "finance.payments.reconcile", "memos.view", "notifications.view", "notifications.update"], isSystem: true } }, { upsert: true });
}
