<script setup>
import { onMounted, onBeforeUnmount } from "vue";
import { useRouter } from "vue-router";
import { api, clearSession } from "./services/api";
const router = useRouter();
let idleTimer = null;
let lastActivity = Date.now();
let timeoutMs = 30 * 60 * 1000;
let timeoutEnabled = true;
const activityEvents = ["pointerdown", "pointermove", "keydown", "scroll", "touchstart"];
function handleUnauthorized() {
    clearTimeout(idleTimer);
    router.replace({ name: "login", query: { reason: "expired" } });
}
function resetIdleTimer() {
    lastActivity = Date.now();
    clearTimeout(idleTimer);
    if (!localStorage.getItem("memoflo_token") || !timeoutEnabled) return;
    idleTimer = setTimeout(expireIdleSession, timeoutMs);
}
async function expireIdleSession() {
    if (Date.now() - lastActivity < timeoutMs) return resetIdleTimer();
    try { await api.logout(); } catch { /* Server-side timeout remains authoritative. */ }
    clearSession();
    router.replace({ name: "login", query: { reason: "idle" } });
}
async function loadSecurityPolicy() {
    if (!localStorage.getItem("memoflo_token")) return;
    try {
        const result = await api.getSecuritySettings();
        applySecurityPolicy(result.data || result);
    } catch {
        // Keep the secure default (30-minute idle timeout) if policy cannot load.
        resetIdleTimer();
    }
}
function applySecurityPolicy(policy = {}) {
    timeoutEnabled = policy.idleTimeoutEnabled !== false;
    timeoutMs = Math.min(480, Math.max(5, Number(policy.idleTimeoutMinutes) || 30)) * 60 * 1000;
    resetIdleTimer();
}
function handlePolicyUpdate(event) { applySecurityPolicy(event.detail || {}); }
onMounted(() => {
    window.addEventListener("memoflo:unauthorized", handleUnauthorized);
    window.addEventListener("memoflo:security-settings-updated", handlePolicyUpdate);
    activityEvents.forEach((event) => window.addEventListener(event, resetIdleTimer, { passive: true }));
    loadSecurityPolicy();
});
onBeforeUnmount(() => {
    clearTimeout(idleTimer);
    window.removeEventListener("memoflo:unauthorized", handleUnauthorized);
    window.removeEventListener("memoflo:security-settings-updated", handlePolicyUpdate);
    activityEvents.forEach((event) => window.removeEventListener(event, resetIdleTimer));
});
</script>

<template>
<router-view />
</template>
