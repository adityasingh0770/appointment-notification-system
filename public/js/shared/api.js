// Thin wrapper around the generated REST endpoints (/api/v1/appointments).
const BASE = "/api/v1/appointments";

async function fetchJson(url, options = {}) {
    let response;
    try { response = await fetch(url, options); }
    catch { throw new Error("Connection lost. Check your network and try again."); }
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || "Couldn't complete this action. Please try again.");
    return body;
}

function request(path, options = {}) {
    return fetchJson(BASE + path, {
        headers: { "Content-Type": "application/json" },
        ...options
    });
}

export const api = {
    snapshot: () => fetchJson("/api/v1/state"),
    ticket: id => request(`/${id}/ticket`, { method: "POST" }),
    undo: (id, eventId, expectedRevision) => request(`/${id}/undo`, {
        method: "POST", body: JSON.stringify({ eventId, expectedRevision })
    }),
    // No trailing slash: Hono routes are strict, so "/appointments/" would 404.
    list: () => request(""),
    register: patient => request("", { method: "POST", body: JSON.stringify(patient) }),
    setStatus: (id, status) =>
        request(`/${id}`, { method: "PUT", body: JSON.stringify({ status }) }),
    // No-show: back to Waiting, behind everyone already waiting.
    skip: (id) =>
        request(`/${id}`, { method: "PUT", body: JSON.stringify({ skip: true }) }),
    remove: (id) => request(`/${id}`, { method: "DELETE" })
};

export default api;
