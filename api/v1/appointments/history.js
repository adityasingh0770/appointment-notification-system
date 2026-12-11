import { randomUUID } from "node:crypto";

export const UNDO_WINDOW_MS = 30000;
const editableFields = ["patientName", "mobileNumber", "age", "gender", "emergency", "pregnant", "priority", "status", "calledAt",
    "completedAt", "requeuedAt", "skipCount", "deletedAt", "callId"];
export const beforeImage = row => Object.fromEntries(editableFields.map(key => [key, row[key] ?? null]));

export function recordAction(row, action, before = null, { now = Date.now(), undoOf } = {}) {
    row.revision = (row.revision ?? 0) + 1;
    const event = {
        id: randomUUID(), action, at: new Date(now).toISOString(), actor: "Staff",
        revision: row.revision, before, ...(undoOf ? { undoOf } : {})
    };
    row.history ??= [];
    row.history.push(event);
    return event;
}

export function undoAction(row, eventId, expectedRevision, now = Date.now()) {
    const event = row.history?.at(-1);
    if (!event || event.id !== eventId || row.revision !== expectedRevision || event.revision !== expectedRevision) {
        return { error: "This appointment changed after that action. Refresh and review its history.", status: 409 };
    }
    if (!event.before || event.action === "undo") return { error: "This action cannot be undone.", status: 409 };
    if (now - Date.parse(event.at) > UNDO_WINDOW_MS) return { error: "The 30-second undo window has expired.", status: 410 };
    for (const field of editableFields) {
        if (event.before[field] == null) delete row[field];
        else row[field] = event.before[field];
    }
    recordAction(row, "undo", null, { now, undoOf: event.id });
    return { row };
}

export function activityFeed(rows, now = Date.now()) {
    return rows.flatMap(row => (row.history ?? []).map(event => ({
        id: event.id, action: event.action, at: event.at, actor: event.actor,
        appointmentId: row.id, appointmentNo: row.appointmentNo, patientName: row.patientName,
        revision: event.revision, undoOf: event.undoOf,
        undoUntil: event.before && event.action !== "undo" && row.revision === event.revision &&
            now - Date.parse(event.at) <= UNDO_WINDOW_MS
            ? new Date(Date.parse(event.at) + UNDO_WINDOW_MS).toISOString() : null
    }))).sort((a, b) => b.at.localeCompare(a.at) || b.revision - a.revision).slice(0, 40);
}
