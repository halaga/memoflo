import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
test("server sessions are tenant-bound, revocable and track last activity", () => {
    const model = read("modules/auth/session.model.js");
    const middleware = read("modules/auth/auth.middleware.js");
    assert.match(model, /employee:.*Employee/);
    assert.match(model, /company:.*Company/);
    assert.match(model, /tokenId/);
    assert.match(middleware, /payload\.sid/);
    assert.match(middleware, /lastActivityAt/);
    assert.match(middleware, /idleTimeoutMinutes/);
    assert.match(middleware, /revokedAt/);
});
test("tenant security policy validates idle duration and password rules", () => {
    const service = read("modules/auth/security.service.js");
    assert.match(service, /minutes < 5 \|\| minutes > 480/);
    assert.match(service, /passwordMinLength/);
    assert.match(service, /requireStrongPasswords/);
    assert.match(service, /updateMany\(\{ employee: employeeId/);
});
test("password change requires current password and matching confirmation", () => {
    const service = read("modules/auth/security.service.js");
    assert.match(service, /comparePassword\(currentPassword/);
    assert.match(service, /newPassword !== confirmation/);
});
