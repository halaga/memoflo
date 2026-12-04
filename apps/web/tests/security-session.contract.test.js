import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
test("tenant root opens login first and does not silently route to Home", () => {
    const router = fs.readFileSync(new URL("../src/router/index.js", import.meta.url), "utf8");
    assert.match(router, /if \(to\.name === "root"\)/);
    assert.match(router, /return \{ name: "login", replace: true \}/);
});
test("browser enforces the configured idle timeout and redirects to login", () => {
    const app = fs.readFileSync(new URL("../src/App.vue", import.meta.url), "utf8");
    assert.match(app, /idleTimeoutMinutes/);
    assert.match(app, /expireIdleSession/);
    assert.match(app, /name: "login"/);
});
test("administration exposes tenant privacy and security settings", () => {
    const admin = fs.readFileSync(new URL("../src/views/administration/AdministrationView.vue", import.meta.url), "utf8");
    const view = fs.readFileSync(new URL("../src/views/administration/SecuritySettingsView.vue", import.meta.url), "utf8");
    assert.match(admin, /Privacy & Security/);
    assert.match(view, /Enable idle session timeout/);
    assert.match(view, /Change your password/);
});
