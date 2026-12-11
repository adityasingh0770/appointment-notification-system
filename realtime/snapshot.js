import {STATUS} from "../api/v1/appointments/rules.js";
import {readRows, activeRows, publicAppointment} from "../storage/appointments.js";
import {activityFeed} from "../api/v1/appointments/history.js";
// Same module the browsers use, so the server and the screens agree on queue order.
import {buildQueue, consultMinutes, DEFAULT_CONSULT_MINUTES} from "../public/js/shared/queue.js";

// CONSULT_MINUTES sets the wait-time estimate used until there is consultation history.
const fallbackMinutes = Number(process.env.CONSULT_MINUTES) || DEFAULT_CONSULT_MINUTES;

/**
 * The currently called appointment is the "Called" one with the latest calledAt.
 * (Calling a new patient does not auto-complete the previous one; the doctor
 * marks it Completed. The display always follows the most recent call.)
 */
export function findCurrent(appointments) {
    return appointments
        .filter(item => item.status === STATUS.CALLED && item.calledAt)
        .sort((a, b) => b.calledAt.localeCompare(a.calledAt))[0] ?? null;
}

/** The most recently called appointment, whatever its status is now (e.g. Completed). */
export function findLastCalled(appointments) {
    return appointments
        .filter(item => item.calledAt)
        .sort((a, b) => b.calledAt.localeCompare(a.calledAt))[0] ?? null;
}

/**
 * Full state message sent to every screen:
 * { type: "state", appointments, current, lastCalled, queue, consultMinutes }.
 * queue = waiting patients in calling order, with position and estimated wait.
 */
export async function buildSnapshot(cause = "sync", rows) {
    rows ??= await readRows();
    const appointments = activeRows(rows).map(row => publicAppointment(row))
        .sort((a, b) => a.appointmentNo - b.appointmentNo);
    const current = findCurrent(appointments);
    const minutes = consultMinutes(appointments, fallbackMinutes);

    return {
        type: "state",
        cause,
        appointments,
        current,
        lastCalled: findLastCalled(appointments),
        queue: buildQueue(appointments, current, Date.now(), minutes),
        activity: activityFeed(rows),
        consultMinutes: minutes,
        serverTime: new Date().toISOString()
    };
}

export function displaySnapshot(state) {
    const { activity, delivery, ...publicState } = state;
    const clean = row => row ? publicAppointment(row, { display: true }) : null;
    return { ...publicState, appointments: state.appointments.map(clean),
        current: clean(state.current), lastCalled: clean(state.lastCalled) };
}
