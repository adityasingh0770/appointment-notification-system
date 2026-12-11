// Thin wrapper around the generated REST endpoints (/api/v1/appointments).
const BASE = "/api/v1/appointments";

async function request(path, options = {}) {
    const response = await fetch(BASE + path, {
        headers: { "Content-Type": "application/json" },
        ...options
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
    return body;
}

export const api = {
    snapshot: () => fetch("/api/v1/state").then(async r => { const body = await r.json(); if (!r.ok) throw new Error(body.error); return body; }),
    ticket: id => request(`/${id}/ticket`, { method: "POST" }),
    undo: (id, eventId, expectedRevision) => request(`/${id}/undo`, {
        method: "POST", body: JSON.stringify({ eventId, expectedRevision })
    }),
    // No trailing slash: Hono routes are strict, so "/appointments/" would 404.
    list: () => request(""),
    register: (patientName, mobileNumber, priority = false) =>
        request("", { method: "POST", body: JSON.stringify({ patientName, mobileNumber, priority }) }),
    setStatus: (id, status) =>
        request(`/${id}`, { method: "PUT", body: JSON.stringify({ status }) }),
    // No-show: back to Waiting, behind everyone already waiting.
    skip: (id) =>
        request(`/${id}`, { method: "PUT", body: JSON.stringify({ skip: true }) }),
    remove: (id) => request(`/${id}`, { method: "DELETE" })
};

export default api;
