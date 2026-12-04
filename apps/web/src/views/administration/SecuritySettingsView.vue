<script setup>
import { onMounted, reactive, ref } from "vue";
import { api } from "../../services/api";

const loading = ref(true);
const saving = ref(false);
const changingPassword = ref(false);
const error = ref("");
const success = ref("");
const settings = reactive({ idleTimeoutEnabled: true, idleTimeoutMinutes: 30, requireStrongPasswords: true, passwordMinLength: 10 });
const password = reactive({ currentPassword: "", newPassword: "", confirmation: "" });
async function load() {
    loading.value = true; error.value = "";
    try { const result = await api.getSecuritySettings(); Object.assign(settings, result.data || result); }
    catch (err) { error.value = err.message || "Unable to load security settings."; }
    finally { loading.value = false; }
}
async function saveSettings() {
    saving.value = true; error.value = ""; success.value = "";
    try { const result = await api.updateSecuritySettings({ ...settings }); Object.assign(settings, result.data || result); success.value = "Company security settings saved."; window.dispatchEvent(new CustomEvent("memoflo:security-settings-updated", { detail: { ...settings } })); }
    catch (err) { error.value = err.message || "Unable to save settings."; }
    finally { saving.value = false; }
}
async function savePassword() {
    changingPassword.value = true; error.value = ""; success.value = "";
    try { const result = await api.changePassword({ ...password }); success.value = result.message || "Password changed."; password.currentPassword = ""; password.newPassword = ""; password.confirmation = ""; }
    catch (err) { error.value = err.message || "Unable to change password."; }
    finally { changingPassword.value = false; }
}
onMounted(load);
</script>

<template>
<div class="page administration-page security-settings-page">
  <div class="page-header"><div><span class="page-kicker">ADMINISTRATION / SECURITY</span><h1>Privacy &amp; Security</h1><p>Manage this company's session and password policies. These settings apply to employees in this tenant.</p></div><RouterLink to="/administration" class="btn btn-secondary">← Administration</RouterLink></div>
  <div v-if="error" class="alert alert-error">{{ error }}</div><div v-if="success" class="alert alert-success">{{ success }}</div>
  <div v-if="loading" class="card">Loading security settings…</div>
  <template v-else>
    <section class="card security-panel"><div class="security-panel-heading"><div><h2>Session security</h2><p>Automatically sign employees out after a period without activity.</p></div><span class="security-status" :class="settings.idleTimeoutEnabled ? 'is-on' : 'is-off'">{{ settings.idleTimeoutEnabled ? 'Enabled' : 'Disabled' }}</span></div>
      <label class="security-toggle"><input v-model="settings.idleTimeoutEnabled" type="checkbox"><span><strong>Enable idle session timeout</strong><small>Inactive sessions are expired by the server and signed out in the browser.</small></span></label>
      <label class="security-field"><span>Idle duration</span><select v-model.number="settings.idleTimeoutMinutes" :disabled="!settings.idleTimeoutEnabled"><option :value="5">5 minutes</option><option :value="10">10 minutes</option><option :value="15">15 minutes</option><option :value="20">20 minutes</option><option :value="30">30 minutes</option><option :value="45">45 minutes</option><option :value="60">1 hour</option><option :value="120">2 hours</option><option :value="240">4 hours</option><option :value="480">8 hours</option></select><small>Choose between 5 minutes and 8 hours. The default is 30 minutes.</small></label>
    </section>
    <section class="card security-panel"><div><h2>Password policy</h2><p>Set the minimum password standard for the tenant.</p></div>
      <label class="security-toggle"><input v-model="settings.requireStrongPasswords" type="checkbox"><span><strong>Require strong passwords</strong><small>Require uppercase, lowercase, a number and a special character.</small></span></label>
      <label class="security-field"><span>Minimum password length</span><select v-model.number="settings.passwordMinLength"><option :value="8">8 characters</option><option :value="10">10 characters</option><option :value="12">12 characters</option><option :value="14">14 characters</option><option :value="16">16 characters</option></select></label>
    </section>
    <div class="security-actions"><button class="btn btn-primary" :disabled="saving" @click="saveSettings">{{ saving ? 'Saving…' : 'Save security settings' }}</button></div>
    <section class="card security-panel password-panel"><div><h2>Change your password</h2><p>Change the password for your own MemoFlo account. Other active sessions will be signed out.</p></div>
      <form class="security-password-form" @submit.prevent="savePassword"><label>Current password<input v-model="password.currentPassword" type="password" autocomplete="current-password" required></label><label>New password<input v-model="password.newPassword" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label><label>Confirm new password<input v-model="password.confirmation" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label><button class="btn btn-secondary" type="submit" :disabled="changingPassword">{{ changingPassword ? 'Updating…' : 'Change password' }}</button></form>
    </section>
    <section class="security-recommendations"><h2>Additional protections</h2><ul><li>Use individual employee accounts; do not share logins.</li><li>Remove access promptly when an employee leaves or changes role.</li><li>Use strong, unique passwords and avoid sending passwords through email or tickets.</li><li>Review the audit log regularly for unusual account and administration activity.</li></ul><p>Multi-factor authentication and administrator session controls are planned for a later security release; they are not represented as active controls yet.</p></section>
  </template>
</div>
</template>

<style scoped>
.security-settings-page{max-width:1100px}.security-panel{padding:24px;margin-bottom:18px}.security-panel h2,.security-recommendations h2{margin:0 0 6px;font-size:1.1rem}.security-panel p{margin:0 0 18px;color:var(--text-muted,#64748b)}.security-panel-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}.security-status{font-size:.78rem;font-weight:700;padding:6px 10px;border-radius:999px}.is-on{background:#dcfce7;color:#166534}.is-off{background:#f1f5f9;color:#475569}.security-toggle{display:flex;gap:12px;align-items:flex-start;padding:16px 0;border-top:1px solid var(--border,#e2e8f0)}.security-toggle input{margin-top:4px;width:18px;height:18px}.security-toggle span,.security-field{display:flex;flex-direction:column;gap:5px}.security-toggle small,.security-field small{color:var(--text-muted,#64748b)}.security-field{max-width:360px;margin-top:14px}.security-field select,.security-password-form input{width:100%;padding:11px 12px;border:1px solid var(--border,#cbd5e1);border-radius:9px;background:var(--surface,#fff);color:inherit}.security-actions{display:flex;justify-content:flex-end;margin:18px 0 28px}.security-password-form{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;align-items:end}.security-password-form label{display:grid;gap:7px;font-size:.9rem}.security-password-form button{grid-column:1/-1;justify-self:start}.security-recommendations{padding:8px 2px 24px}.security-recommendations li{margin:8px 0}.security-recommendations p{color:var(--text-muted,#64748b);font-size:.9rem}@media(max-width:760px){.security-password-form{grid-template-columns:1fr}}
</style>
