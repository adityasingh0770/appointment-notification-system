import {readFile} from "node:fs/promises";
import {dataUrl, STATUS} from "../api/v1/appointments/rules.js";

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

/** Full state message sent to every screen: { type: "state", appointments, current, lastCalled }. */
export async function buildSnapshot(cause = "sync") {
    const appointments = JSON.parse(await readFile(dataUrl, "utf8"))
        .sort((a, b) => a.appointmentNo - b.appointmentNo);

    return {
        type: "state",
        cause,
        appointments,
        current: findCurrent(appointments),
        lastCalled: findLastCalled(appointments),
        serverTime: new Date().toISOString()
    };
}
