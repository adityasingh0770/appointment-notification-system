// Queue order and wait-time estimates, shared by the server (realtime/snapshot.js)
// and both screens, so everyone agrees on who is next and how long the wait is.
// Pure functions: no DOM, no Node APIs.
import { priorityLevel } from "./patient-priority.js";

export const DEFAULT_CONSULT_MINUTES = 5;
const SAMPLE_SIZE = 10;          // last N completed consultations
const MIN_CONSULT_MINUTES = 1;   // shorter ones are mis-clicks or demo clicks, not consultations
const MAX_CONSULT_MINUTES = 120; // ignore obviously stale ones (left open over lunch)
const MIN_SAMPLES = 3;           // keep the default until there are a few real consultations

const minutesBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / 60000;

/**
 * Typical consultation length in minutes: the median of the last 10 completed
 * consultations (calledAt -> completedAt). A median ignores the odd very short
 * one (e.g. a recall refreshed calledAt) or very long one. Consultations under a
 * minute are ignored, and the default is used until there are at least 3 real ones.
 */
export function consultMinutes(appointments, fallback = DEFAULT_CONSULT_MINUTES) {
    const durations = appointments
        .filter(a => a.status === "Completed" && a.calledAt && a.completedAt)
        .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
        .slice(0, SAMPLE_SIZE)
        .map(a => minutesBetween(a.calledAt, a.completedAt))
        .filter(m => m >= MIN_CONSULT_MINUTES && m <= MAX_CONSULT_MINUTES)
        .sort((a, b) => a - b);

    if (durations.length < MIN_SAMPLES) return fallback;
    const mid = Math.floor(durations.length / 2);
    const median = durations.length % 2 ? durations[mid] : (durations[mid - 1] + durations[mid]) / 2;
    return Math.max(1, Math.round(median));
}

/**
 * Waiting patients in calling order:
 *  1. emergencies, then seniors/pregnant patients, then regular arrivals,
 *  2. within each group, by registration time, or the time
 *     they were skipped. So a skipped patient goes to the back of their group:
 *     behind everyone already waiting, except that priority patients stay ahead
 *     of non-priority ones.
 * Rows saved before these features existed simply have no priority / requeuedAt.
 */
export function orderWaiting(appointments) {
    const queuedAt = a => a.requeuedAt ?? a.createdAt;
    return appointments
        .filter(a => a.status === "Waiting")
        .sort((a, b) =>
            (priorityLevel(b) - priorityLevel(a)) ||
            queuedAt(a).localeCompare(queuedAt(b)) ||
            a.appointmentNo - b.appointmentNo);
}

/**
 * The waiting queue with position (1 = next) and estimated wait in minutes.
 * The patient being seen now is assumed to need the rest of a typical consultation.
 */
export function buildQueue(appointments, current, now = Date.now(), minutes = consultMinutes(appointments)) {
    const remainingForCurrent = current?.calledAt
        ? Math.max(0, minutes - minutesBetween(current.calledAt, new Date(now).toISOString()))
        : 0;

    return orderWaiting(appointments).map((a, index) => ({
        id: a.id,
        appointmentNo: a.appointmentNo,
        patientName: a.patientName,
        priority: Boolean(a.priority),
        skipCount: a.skipCount ?? 0,
        position: index + 1,
        etaMinutes: Math.round(remainingForCurrent + index * minutes)
    }));
}

/** "now", "~1 min", "~12 min", "~1 h 5 min". */
export function formatEta(minutes) {
    if (minutes <= 0) return "now";
    if (minutes < 60) return `~${minutes} min`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m ? `~${h} h ${m} min` : `~${h} h`;
}
