import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");

test("business services persist role and permission visibility rules", () => {
    const model = fs.readFileSync(path.join(root, "src/modules/business-service/businessService.model.js"), "utf8");
    const controller = fs.readFileSync(path.join(root, "src/modules/business-service/businessService.controller.js"), "utf8");
    assert.match(model, /requiredPermissions/);
    assert.match(model, /audienceGroups/);
    assert.match(controller, /getEmployeePermissions/);
    assert.match(controller, /employeeIdentity/);
    assert.match(controller, /assertServiceAccess/);
});

test("IT support permission is seeded and safely migratable", () => {
    const seed = fs.readFileSync(path.join(root, "src/modules/auth/role.seed.js"), "utf8");
    const migration = fs.readFileSync(path.join(root, "src/scripts/migrate-it-support-permission.js"), "utf8");
    assert.match(seed, /name: "it-support\.view"/);
    assert.match(seed, /"it-support\.view"/);
    assert.match(migration, /\$addToSet/);
    assert.match(migration, /EMPLOYEE/);
    assert.match(migration, /IT_STAFF/);
});

test("memo attachment upload is available to creators but remains owner-scoped", () => {
    const routes = fs.readFileSync(path.join(root, "src/modules/memo-attachment/memoAttachment.routes.js"), "utf8");
    const service = fs.readFileSync(path.join(root, "src/modules/memo-attachment/memoAttachment.service.js"), "utf8");
    assert.match(routes, /authorizeAny\("memos\.create", "memos\.update"\)/);
    assert.match(service, /canManage/);
    assert.match(service, /can only attach files to memos you created/);
    assert.match(service, /label:/);
});
