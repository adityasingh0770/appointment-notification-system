// Small display helpers shared by both screens.

export function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, ch => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[ch]);
}

export function formatTime(iso) {
    if (!iso) return "—";
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/** Shows only the last 4 digits, e.g. "******3021". */
export function maskMobile(mobile) {
    const digits = String(mobile ?? "");
    return digits.length > 4 ? "*".repeat(digits.length - 4) + digits.slice(-4) : digits;
}

/** Sets the little "Live / Reconnecting" pill in the header. */
export function setConnectionStatus(online) {
    const pill = document.getElementById("connectionStatus");
    if (!pill) return;
    pill.classList.toggle("online", online);
    pill.classList.toggle("offline", !online);
    pill.textContent = online ? "Live" : "Reconnecting…";
}
