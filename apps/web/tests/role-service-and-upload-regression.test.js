import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");

test("IT catalogue exposes only the consolidated support and request entry points", () => {
    const source = fs.readFileSync(path.join(root, "src/views/ServicesView.vue"), "utf8");
    assert.match(source, /slug: "it-support"/);
    assert.match(source, /slug === "it-request"/);
    assert.doesNotMatch(source, /name: "IT Request"/);
    assert.match(source, /category === "it" \|\| category\.startsWith\("it "\)/);
    assert.match(source, /category === "information technology"/);
    assert.match(source, /"software-installation", "internet-subscription", "laptop-request"/);
    assert.match(source, /visibleCatalog/);
});

test("service catalogue visibility supports role permissions and role or position audiences", () => {
    const source = fs.readFileSync(path.join(root, "src/views/ServicesView.vue"), "utf8");
    assert.match(source, /requiredPermissions/);
    assert.match(source, /audienceGroups/);
    assert.match(source, /position\.title/);
    assert.match(source, /employeePermissions/);
});

test("memo composer uploads required documents before submitting the memo", () => {
    const source = fs.readFileSync(path.join(root, "src/views/memos/CreateMemoView.vue"), "utf8");
    assert.match(source, /Upload the required document/);
    assert.match(source, /uploadSelectedFiles\(draft\._id\)/);
    assert.doesNotMatch(source, /Upload controls are managed from the memo record/);
});
