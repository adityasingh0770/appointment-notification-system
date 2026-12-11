// Keep each appointment and its action history in the same atomic JSON write.
import { readFile, writeFile, rename, unlink } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { dataUrl } from "../api/v1/appointments/rules.js";
import { priorityLevel } from "../public/js/shared/patient-priority.js";

export const readRows = async () => JSON.parse(await readFile(dataUrl, "utf8"));

export async function writeRows(rows) {
    const target = fileURLToPath(dataUrl);
    const temporary = `${target}.${randomUUID()}.tmp`;
    try {
        await writeFile(temporary, JSON.stringify(rows, null, 2) + "\n", { mode: 0o600 });
        await rename(temporary, target);
    } finally {
        await unlink(temporary).catch(error => { if (error.code !== "ENOENT") throw error; });
    }
}

export const activeRows = rows => rows.filter(row => !row.deletedAt);

// Explicit allow-list: ticket hashes and before-images never leave staff storage.
export function publicAppointment(row, { display = false } = {}) {
    const fields = ["id", "appointmentNo", "patientName", "priority", "status", "createdAt",
        "calledAt", "completedAt", "requeuedAt", "skipCount", "callId", "revision", "lastAction"];
    if (!display) fields.push("mobileNumber", "age", "gender", "emergency", "pregnant");
    const result = Object.fromEntries(fields.filter(key => row[key] !== undefined).map(key => [key, row[key]]));
    result.priorityRank = priorityLevel(row);
    result.priority = result.priorityRank > 0;
    result.lastAction = row.history?.at(-1)?.action ?? row.lastAction ?? null;
    if (!display) result.ticketActive = Boolean(row.ticket && Date.parse(row.ticket.expiresAt) > Date.now());
    return result;
}
