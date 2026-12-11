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
    // No trailing slash: Hono routes are strict, so "/appointments/" would 404.
    list: () => request(""),
    register: (patientName, mobileNumber) =>
        request("", { method: "POST", body: JSON.stringify({ patientName, mobileNumber }) }),
    setStatus: (id, status) =>
        request(`/${id}`, { method: "PUT", body: JSON.stringify({ status }) }),
    remove: (id) => request(`/${id}`, { method: "DELETE" })
};

export default api;
