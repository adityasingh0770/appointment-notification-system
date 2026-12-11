// Shared rules for the appointments resource.
// Added on top of the generated handlers (which only read/write the JSON file).
import path from "node:path";
import { pathToFileURL } from "node:url";
import { GENDERS } from "../../../public/js/shared/patient-priority.js";

// Location of the JSON "database". APPOINTMENTS_FILE lets tests use a temp file.
export const dataUrl = process.env.APPOINTMENTS_FILE
    ? pathToFileURL(path.resolve(process.env.APPOINTMENTS_FILE))
    : new URL("../../../data/appointments.json", import.meta.url);

export const STATUS = Object.freeze({
    WAITING: "Waiting",
    CALLED: "Called",
    COMPLETED: "Completed",
});

const ALLOWED_STATUSES = Object.values(STATUS);
const MOBILE_PATTERN = /^[0-9]{10}$/;

/**
 * Validates patient fields from a request body.
 * partial = true (update) means missing fields are allowed.
 * Returns { value } with cleaned fields, or { error } with a message.
 */
export function validatePatient(body, { partial = false } = {}) {
    const value = {};

    if (body.patientName !== undefined || !partial) {
        const name = String(body.patientName ?? "").trim().replace(/\s+/g, " ");
        if (name.length < 2) return { error: "Patient name must have at least 2 characters." };
        if (name.length > 60) return { error: "Patient name must be 60 characters or fewer." };
        value.patientName = name;
    }

    if (body.mobileNumber !== undefined || !partial) {
        const mobile = String(body.mobileNumber ?? "").replace(/[\s-]/g, "");
        if (!MOBILE_PATTERN.test(mobile)) return { error: "Mobile number must be exactly 10 digits." };
        value.mobileNumber = mobile;
    }

    if (body.age !== undefined || !partial) {
        if (!Number.isInteger(body.age) || body.age < 0 || body.age > 120) {
            return { error: "Age must be a whole number from 0 to 120." };
        }
        value.age = body.age;
    }
    if (body.gender !== undefined || !partial) {
        if (!GENDERS.includes(body.gender)) return { error: "Choose a valid gender." };
        value.gender = body.gender;
    }
    for (const field of ["emergency", "pregnant"]) {
        if (body[field] !== undefined || !partial) {
            if (body[field] !== undefined && typeof body[field] !== "boolean") return { error: `${field} must be true or false.` };
            value[field] = body[field] ?? false;
        }
    }
    if (value.pregnant && value.gender && value.gender !== "Female") return { error: "Pregnancy priority requires Female as the selected gender." };
    if (body.priority !== undefined || body.priorityRank !== undefined) return { error: "Priority is calculated from age, emergency and pregnancy details." };

    if (body.status !== undefined) {
        if (!ALLOWED_STATUSES.includes(body.status)) {
            return { error: `Status must be one of: ${ALLOWED_STATUSES.join(", ")}.` };
        }
        value.status = body.status;
    }

    return { value };
}

/**
 * "Skip" (patient did not come when called): back to Waiting, and behind everyone
 * already waiting. The status stays one of Waiting / Called / Completed; requeuedAt
 * moves the patient in the queue order (see public/js/shared/queue.js).
 */
export function applySkip(row, now = new Date().toISOString()) {
    row.status = STATUS.WAITING;
    row.calledAt = null;
    row.callId = null;
    row.completedAt = null;
    row.requeuedAt = now;
    row.skipCount = (row.skipCount ?? 0) + 1;
    return row;
}

/** Sets calledAt / completedAt to match a status change. */
export function applyStatusTimestamps(row, status, now = new Date().toISOString()) {
    if (status === STATUS.CALLED) {
        row.calledAt = now;          // also refreshed on "recall"
        row.completedAt = null;
    } else if (status === STATUS.COMPLETED) {
        row.completedAt = now;
    } else if (status === STATUS.WAITING) {
        row.calledAt = null;
        row.completedAt = null;
    }
    return row;
}

// Every handler does read -> modify -> write on the same file. Running those
// one at a time stops two simultaneous requests from overwriting each other.
let queue = Promise.resolve();
export function withWriteLock(task) {
    const run = queue.then(task, task);
    queue = run.catch(() => {});
    return run;
}
