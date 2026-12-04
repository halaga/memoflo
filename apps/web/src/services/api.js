const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
function getToken() {
    return localStorage.getItem("memoflo_token");
}
export function assetUrl(value) {
    if (!value)
        return "";
    if (/^(https?:|data:|blob:)/i.test(String(value)))
        return String(value);
    const origin = API_URL.replace(/\/api\/?$/, "");
    return `${origin}${String(value).startsWith("/") ? value : `/${value}`}`;
}
async function request(path, options = {}) {
    const token = getToken();
    const isFormData = options.body instanceof FormData;
    const headers = {
        ...(isFormData ? {} : { "Content-Type": "application/json" }),
        ...(options.headers || {}),
    };
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }
    const response = await fetch(`${API_URL}${path}`, {
        ...options,
        headers,
    });
    let result = {};
    try {
        result = await response.json();
    }
    catch {
        result = {};
    }
    if (response.status === 401) {
        clearSession();
        window.dispatchEvent(new CustomEvent("memoflo:unauthorized"));
    }
    if (!response.ok) {
        throw new Error(result?.message ||
            result?.error ||
            `Request failed (${response.status})`);
    }
    return result;
}
export function normalizeList(result, keys = []) {
    if (Array.isArray(result)) {
        return result;
    }
    for (const key of keys) {
        if (Array.isArray(result?.[key])) {
            return result[key];
        }
    }
    return Array.isArray(result?.data) ? result.data : [];
}
export function tenantSlug() {
    const host = window.location.hostname.toLowerCase();
    if (host.endsWith(".memoflo.com") || host.endsWith(".localhost")) {
        const slug = host.split(".")[0];
        return ["www", "app"].includes(slug) ? null : slug;
    }
    return null;
}
export function tenantWorkspaceUrl(slug) {
    const normalized = String(slug || "").trim().toLowerCase();
    if (!normalized)
        throw new Error("The new company workspace has no slug.");
    const { hostname, port, protocol } = window.location;
    let baseDomain;
    if (hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".localhost")) {
        baseDomain = "localhost";
    }
    else if (hostname === "memoflo.com" || hostname === "www.memoflo.com" || hostname.endsWith(".memoflo.com")) {
        baseDomain = "memoflo.com";
    }
    else {
        // For custom/self-hosted deployments, retain the current host rather than
        // inventing a tenant domain that DNS may not serve.
        return `${protocol}//${hostname}${port ? `:${port}` : ""}/login`;
    }
    return `${protocol}//${normalized}.${baseDomain}${port ? `:${port}` : ""}/login`;
}
export const api = {
    login(email, password) {
        return request("/auth/login", {
            method: "POST",
            body: JSON.stringify({
                email,
                password,
                companySlug: tenantSlug(),
            }),
        });
    },
    me() {
        return request("/auth/me");
    },
    getTenant(slug) {
        return request(`/company/public/${encodeURIComponent(slug)}`);
    },
    getCompanyWorkspace() {
        return request("/company/workspace");
    },
    getSecuritySettings() { return request("/company/security"); },
    updateSecuritySettings(settings) { return request("/company/security", { method: "PATCH", body: JSON.stringify(settings) }); },
    changePassword(data) { return request("/auth/change-password", { method: "PATCH", body: JSON.stringify(data) }); },
    logout() { return request("/auth/logout", { method: "POST" }); },
    updateCompanyProfile(profile) {
        return request("/company/profile", { method: "PATCH", body: JSON.stringify({ profile }) });
    },
    updateCompanyModules(modules) {
        return request("/company/modules", {
            method: "PATCH",
            body: JSON.stringify({ modules }),
        });
    },
    updateCompanyBranding(branding) {
        return request("/company/branding", {
            method: "PATCH",
            body: JSON.stringify({ branding }),
        });
    },
    updateCompanySignature(signature) {
        return request("/company/signature", {
            method: "PATCH",
            body: JSON.stringify({ signature }),
        });
    },
    listAuditLogs(filters = {}) {
        const params = new URLSearchParams();
        Object.entries(filters).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== "") {
                params.set(key, value);
            }
        });
        const query = params.toString();
        return request(`/audit${query ? `?${query}` : ""}`);
    },
    listRoles() {
        return request("/roles");
    },
    listPermissions() {
        return request("/roles/permissions");
    },
    getRole(id) {
        return request(`/roles/${id}`);
    },
    createRole(data) {
        return request("/roles", {
            method: "POST",
            body: JSON.stringify(data),
        });
    },
    updateRole(id, data) {
        return request(`/roles/${id}`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },
    deleteRole(id) {
        return request(`/roles/${id}`, {
            method: "DELETE",
        });
    },
    assignEmployeeRole(roleId, employeeId) {
        return request(`/roles/${roleId}/assign/${employeeId}`, {
            method: "PATCH",
        });
    },
    listEmployees() {
        return request("/employees");
    },
    listEmployeeDirectory(query = "") {
        const q = query ? `?q=${encodeURIComponent(query)}` : "";
        return request(`/employees/directory${q}`);
    },
    createEmployee(data) {
        return request("/employees", {
            method: "POST",
            body: JSON.stringify(data),
        });
    },
    inviteEmployee(data) {
        return request("/employees/invitations", {
            method: "POST",
            body: JSON.stringify(data),
        });
    },
    getEmployeeInvitation(token) {
        return request(`/employees/invitations/${encodeURIComponent(token)}`);
    },
    acceptEmployeeInvitation(token, password, passwordConfirmation) {
        return request("/employees/invitations/accept", {
            method: "POST",
            body: JSON.stringify({ token, password, passwordConfirmation }),
        });
    },
    updateEmployee(id, data) {
        return request(`/employees/${id}`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },
    resetEmployeePassword(id, password = null) {
        return request(`/employees/${id}/reset-password`, {
            method: "PATCH",
            body: JSON.stringify(password ? { password } : {}),
        });
    },
    deactivateEmployee(id) {
        return request(`/employees/${id}`, {
            method: "DELETE",
        });
    },
    getEmployee(id) {
        return request(`/employees/${encodeURIComponent(id)}`);
    },
    listEmployeeDocuments(employeeId) {
        return request(`/employees/${encodeURIComponent(employeeId)}/documents`);
    },
    uploadEmployeeAvatar(employeeId, file) {
        const form = new FormData();
        form.append("file", file);
        return request(`/employees/${encodeURIComponent(employeeId)}/avatar`, {
            method: "POST",
            body: form,
        });
    },
    uploadEmployeeDocument(employeeId, documentType, file) {
        const form = new FormData();
        form.append("file", file);
        form.append("documentType", documentType);
        return request(`/employees/${encodeURIComponent(employeeId)}/documents`, {
            method: "POST",
            body: form,
        });
    },
    downloadEmployeeDocument(documentId) {
        const token = getToken();
        return fetch(`${API_URL}/employees/documents/${encodeURIComponent(documentId)}/download`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
    },
    removeEmployeeDocument(documentId) {
        return request(`/employees/documents/${encodeURIComponent(documentId)}`, {
            method: "DELETE",
        });
    },
    listInventory(filters = {}) {
        const params = new URLSearchParams();
        Object.entries(filters).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== "")
                params.set(key, value);
        });
        const query = params.toString();
        return request(`/inventory${query ? `?${query}` : ""}`);
    },
    listInventoryMovements(itemId = "", limit = 100) {
        const params = new URLSearchParams({ limit: String(limit) });
        if (itemId) params.set("itemId", itemId);
        return request(`/inventory/movements?${params.toString()}`);
    },
    createInventoryMovement(data) {
        return request("/inventory/movements", { method: "POST", body: JSON.stringify(data) });
    },
    createInventory(data) {
        return request("/inventory", {
            method: "POST",
            body: JSON.stringify(data)
        });
    },
    updateInventory(id, data) {
        return request(`/inventory/${encodeURIComponent(id)}`, {
            method: "PATCH",
            body: JSON.stringify(data)
        });
    },
    deleteInventory(id) {
        return request(`/inventory/${encodeURIComponent(id)}`, { method: "DELETE" });
    },
    listPositions() {
        return request("/positions");
    },
    createPosition(data) {
        return request("/positions", {
            method: "POST",
            body: JSON.stringify(data),
        });
    },
    updatePosition(id, data) {
        return request(`/positions/${id}`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },
    deletePosition(id) {
        return request(`/positions/${id}`, {
            method: "DELETE",
        });
    },
    listDepartments() {
        return request("/departments");
    },
    createDepartment(data) {
        return request("/departments", {
            method: "POST",
            body: JSON.stringify(data),
        });
    },
    updateDepartment(id, data) {
        return request(`/departments/${id}`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },
    deleteDepartment(id) {
        return request(`/departments/${id}`, {
            method: "DELETE",
        });
    },
    listDesignations() {
        return request("/designations");
    },
    createDesignation(data) {
        return request("/designations", {
            method: "POST",
            body: JSON.stringify(data),
        });
    },
    updateDesignation(id, data) {
        return request(`/designations/${id}`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },
    deleteDesignation(id) {
        return request(`/designations/${id}`, {
            method: "DELETE",
        });
    },
    listSBUs() {
        return request("/sbus");
    },
    createSBU(data) {
        return request("/sbus", {
            method: "POST",
            body: JSON.stringify(data),
        });
    },
    updateSBU(id, data) {
        return request(`/sbus/${id}`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },
    deleteSBU(id) {
        return request(`/sbus/${id}`, {
            method: "DELETE",
        });
    },
    listBusinessServices() {
        return request("/business-services");
    },
    listBills() { return request("/billing/bills"); },
    createBill(payload) { return request("/billing/bills", { method: "POST", body: JSON.stringify(payload) }); },
    listPayments() { return request("/billing/payments"); },
    recordPayment(payload) { return request("/billing/payments", { method: "POST", body: JSON.stringify(payload) }); },
    updatePaymentAction(id, action, reason = "") { return request(`/billing/payments/${id}/action`, { method: "PATCH", body: JSON.stringify({ action, reason }) }); },
    listBusinessServicesAdmin() {
        return request("/business-services/admin/all");
    },
    getBusinessService(id) {
        return request(`/business-services/${id}`);
    },
    createBusinessService(data) {
        return request("/business-services", {
            method: "POST",
            body: JSON.stringify(data)
        });
    },
    updateBusinessService(id, data) {
        return request(`/business-services/${id}`, {
            method: "PATCH",
            body: JSON.stringify(data)
        });
    },
    deleteBusinessService(id) {
        return request(`/business-services/${id}`, { method: "DELETE" });
    },
    listMemos() {
        return request("/memos");
    },
    listMemoEvents(memoId) {
        return request(`/memo-events/memo/${memoId}`);
    },
    listMemoAttachments(memoId) {
        return request(`/memo-attachments/${memoId}`);
    },
    uploadMemoAttachment(memoId, file) {
        const form = new FormData();
        form.append("file", file);
        return request(`/memo-attachments/${memoId}`, {
            method: "POST",
            body: form
        });
    },
    downloadMemoAttachment(memoId, attachmentId) {
        const token = getToken();
        return fetch(`${API_URL}/memo-attachments/${memoId}/${attachmentId}/download`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
    },
    removeMemoAttachment(memoId, attachmentId) {
        return request(`/memo-attachments/${memoId}/${attachmentId}`, { method: "DELETE" });
    },
    getMemo(id) {
        return request(`/memos/${id}`);
    },
    createMemo(payload) {
        return request("/memos", {
            method: "POST",
            body: JSON.stringify(payload),
        });
    },
    updateMemo(id, payload) {
        return request(`/memos/${id}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
        });
    },
    updateMemoCorrection(id, payload) {
        return request(`/memos/${id}/correction`, {
            method: "PATCH",
            body: JSON.stringify(payload),
        });
    },
    submitMemo(id) {
        return request(`/memos/${id}/submit`, { method: "POST" });
    },
    listWorkflows() {
        return request("/workflow");
    },
    getWorkflow(id) {
        return request(`/workflow/${id}`);
    },
    createWorkflow(payload) {
        return request("/workflow", {
            method: "POST",
            body: JSON.stringify(payload),
        });
    },
    updateWorkflow(id, payload) {
        return request(`/workflow/${id}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
        });
    },
    deleteWorkflow(id) {
        return request(`/workflow/${id}`, {
            method: "DELETE",
        });
    },
    addWorkflowStep(id, payload) {
        return request(`/workflow/${id}/steps`, {
            method: "POST",
            body: JSON.stringify(payload),
        });
    },
    updateWorkflowStep(workflowId, stepId, payload) {
        return request(`/workflow/${workflowId}/steps/${stepId}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
        });
    },
    reorderWorkflowStep(workflowId, stepId, order) {
        return request(`/workflow/${workflowId}/steps/${stepId}/reorder`, {
            method: "PATCH",
            body: JSON.stringify({ order }),
        });
    },
    delegateWorkflowInstance(instanceId, employeeId, reason = "") {
        return request(`/workflow/instances/${instanceId}/delegate`, {
            method: "POST",
            body: JSON.stringify({ employeeId, reason }),
        });
    },
    reassignWorkflowInstance(instanceId, employeeId, reason = "") {
        return request(`/workflow/instances/${instanceId}/reassign`, {
            method: "POST",
            body: JSON.stringify({ employeeId, reason }),
        });
    },
    deleteWorkflowStep(workflowId, stepId) {
        return request(`/workflow/${workflowId}/steps/${stepId}`, {
            method: "DELETE",
        });
    },
    reactivateWorkflowStep(workflowId, stepId, payload = {}) {
        return request(`/workflow/${workflowId}/steps/${stepId}/reactivate`, {
            method: "PATCH",
            body: JSON.stringify(payload),
        });
    },
    resolvePosition(id) {
        return request(`/workflow/resolve-position/${id}`);
    },
    startWorkflow(workflowId, resourceType, resourceId) {
        return request(`/workflow/${workflowId}/start`, {
            method: "POST",
            body: JSON.stringify({ resourceType, resourceId }),
        });
    },
    getWorkflowInstance(instanceId) {
        return request(`/workflow/instances/${instanceId}`);
    },
    getCurrentWorkflowStep(instanceId) {
        return request(`/workflow/instances/${instanceId}/current-step`);
    },
    advanceWorkflow(instanceId, comment = "") {
        return request(`/workflow/instances/${instanceId}/advance`, {
            method: "POST",
            body: JSON.stringify({ comment }),
        });
    },
    rejectWorkflow(instanceId, comment = "") {
        return request(`/workflow/instances/${instanceId}/reject`, {
            method: "POST",
            body: JSON.stringify({ comment }),
        });
    },
    returnWorkflowForCorrection(instanceId, comment = "") {
        return request(`/workflow/instances/${instanceId}/return-for-correction`, {
            method: "POST",
            body: JSON.stringify({ comment }),
        });
    },
    cancelWorkflow(instanceId, comment = "") {
        return request(`/workflow/instances/${instanceId}/cancel`, {
            method: "POST",
            body: JSON.stringify({ comment }),
        });
    },
    resubmitWorkflow(instanceId, comment = "") {
        return request(`/workflow/instances/${instanceId}/resubmit`, {
            method: "POST",
            body: JSON.stringify({ comment }),
        });
    },
    listLeaveTypes() {
        return request("/leave/types");
    },
    listLeaveBalances(year) {
        const query = year ? `?year=${encodeURIComponent(year)}` : "";
        return request(`/leave/balances${query}`);
    },
    listLeaveRequests(mode = "mine") {
        return request(`/leave/requests?mode=${encodeURIComponent(mode)}`);
    },
    getLeaveRequest(id) {
        return request(`/leave/requests/${id}`);
    },
    createLeaveRequest(data) {
        return request("/leave/requests", {
            method: "POST",
            body: JSON.stringify(data)
        });
    },
    decideLeaveRequest(id, decision, comment = "") {
return request(`/leave/requests/${id}/decision`, { method: "POST", body: JSON.stringify({ decision, comment }) });
    },
    fileLeaveRequest(id, comment = "") {
        return request(`/leave/requests/${id}/file`, { method: "POST", body: JSON.stringify({ comment }) });
    },
    cancelLeaveRequest(id) {
        return request(`/leave/requests/${id}/cancel`, { method: "POST" });
    },
    createLeaveType(data) {
        return request("/leave/types", {
            method: "POST",
            body: JSON.stringify(data)
        });
    },
    updateLeaveType(id, data) {
        return request(`/leave/types/${id}`, {
            method: "PATCH",
            body: JSON.stringify(data)
        });
    },
    listProcurementRequests(mode = "mine") {
        return request(`/procurement?mode=${encodeURIComponent(mode)}`);
    },
    getProcurementRequest(id) {
        return request(`/procurement/${id}`);
    },
    createProcurementRequest(data) {
        return request("/procurement", {
            method: "POST",
            body: JSON.stringify(data)
        });
    },
    actProcurementRequest(id, data) {
        return request(`/procurement/${id}/action`, {
            method: "POST",
            body: JSON.stringify(data)
        });
    },
    listServiceRequests(filters = {}) {
        const params = new URLSearchParams();
        Object.entries(filters).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== "")
                params.set(key, value);
        });
        const query = params.toString();
        return request(`/service-requests${query ? `?${query}` : ""}`);
    },
    getServiceRequest(id) {
        return request(`/service-requests/${id}`);
    },
    addServiceRequestComment(id, message) {
        return request(`/service-requests/${id}/comments`, {
            method: "POST",
            body: JSON.stringify({ message }),
        });
    },
    updateServiceRequest(id, data) {
        return request(`/service-requests/${id}`, {
            method: "PATCH",
            body: JSON.stringify(data),
        });
    },
    createServiceRequest(data) {
        return request("/service-requests", {
            method: "POST",
            body: JSON.stringify(data)
        });
    },
    listAnnouncements() { return request("/announcements"); },
    createAnnouncement(data) { return request("/announcements", {
        method: "POST",
        body: JSON.stringify(data)
    }); },
    updateAnnouncement(id, data) { return request(`/announcements/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data)
    }); },
    archiveAnnouncement(id) { return request(`/announcements/${id}`, { method: "DELETE" }); },
    listNotifications() {
        return request("/notifications");
    },
    markNotificationRead(id) {
        return request(`/notifications/${id}/read`, {
            method: "PATCH",
        });
    },
    markAllNotificationsRead() {
        return request("/notifications/read-all", {
            method: "PATCH",
        });
    },
};
export function saveSession(result) {
    if (result?.token) {
        localStorage.setItem("memoflo_token", result.token);
    }
    if (result?.employee) {
        localStorage.setItem("memoflo_employee", JSON.stringify(result.employee));
    }
}
export function clearSession() {
    localStorage.removeItem("memoflo_token");
    localStorage.removeItem("memoflo_employee");
}
export function getSavedEmployee() {
    try {
        return JSON.parse(localStorage.getItem("memoflo_employee") || "null");
    }
    catch {
        return null;
    }
}
export default api;
