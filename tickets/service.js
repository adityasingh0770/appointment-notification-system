import QRCode from "qrcode";
import { hashToken, newToken } from "../security/access.js";
import { activeRows } from "../storage/appointments.js";
import { UNDO_WINDOW_MS } from "../api/v1/appointments/history.js";
import { publicBaseUrl } from "../config/public-url.js";
import { buildQueue, consultMinutes, DEFAULT_CONSULT_MINUTES } from "../public/js/shared/queue.js";

export function shareUrl(c, path, token) {
    const base = publicBaseUrl() || new URL(c.req.url).origin;
    const url = new URL(path, base);
    url.hash = token;
    return url.href;
}

export async function qrShare(url) {
    return { url, qrDataUrl: await QRCode.toDataURL(url, { width: 240, margin: 4, errorCorrectionLevel: "M" }) };
}

export function issueTicket(row, now = Date.now()) {
    const token = newToken();
    row.ticket = { hash: hashToken(token), expiresAt: new Date(now + 24 * 3600000).toISOString() };
    return token;
}

export function ticketState(rows, tokenHash, cause = "sync", now = Date.now()) {
    const row = rows.find(a => a.ticket?.hash === tokenHash && Date.parse(a.ticket.expiresAt) > now);
    if (!row) return { type: "ticket", valid: false, error: "This ticket expired or was replaced or removed." };
    if (row.deletedAt) {
        const event = row.history?.at(-1);
        const recoverable = event?.action === "delete" && now - Date.parse(event.at) <= UNDO_WINDOW_MS;
        return { type: "ticket", valid: false, recoverable,
            error: recoverable ? "Reception removed this appointment. It can still be restored briefly." : "This appointment was removed." };
    }
    const active = activeRows(rows);
    const current = active.filter(a => a.status === "Called" && a.calledAt)
        .sort((a, b) => b.calledAt.localeCompare(a.calledAt))[0] ?? null;
    const fallback = Number(process.env.CONSULT_MINUTES) || DEFAULT_CONSULT_MINUTES;
    const queue = buildQueue(active, current, now, consultMinutes(active, fallback));
    const place = queue.find(a => a.id === row.id);
    // No names, phone numbers, history, internal IDs or other patients' records.
    return {
        type: "ticket", valid: true, cause, appointmentNo: row.appointmentNo,
        status: row.status, position: place?.position ?? null,
        lastAction: row.history?.at(-1)?.action ?? null,
        patientsAhead: place ? place.position - 1 : 0, etaMinutes: place?.etaMinutes ?? null,
        nowServing: current?.appointmentNo ?? null,
        isCurrent: current?.id === row.id, calledAt: row.calledAt ?? null,
        expiresAt: row.ticket.expiresAt, serverTime: new Date(now).toISOString()
    };
}
