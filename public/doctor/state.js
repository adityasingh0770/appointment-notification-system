// The doctor screen's in-memory copy of the server state.
import { api } from "../js/shared/api.js";
import { render } from "./render.js";
import { buildQueue, consultMinutes } from "../js/shared/queue.js";

export const state = {
    appointments: [],   // every appointment, sorted by appointment number
    current: null,      // the appointment currently called (latest calledAt)
    queue: [],          // waiting patients in calling order, with position + estimated wait
    consultMinutes: null, // typical consultation length used for the estimates
    filter: "All",      // table filter: All | Waiting | Called | Completed
    live: null          // WebSocket handle from connectLive()
};

export function applySnapshot({ appointments, current, consultMinutes: minutes }) {
    state.appointments = appointments;
    state.current = current;
    if (minutes) state.consultMinutes = minutes;
    refreshQueue();
    render(state);
}

/** Recomputes queue order and wait estimates (also every 30 s, as time passes). */
export function refreshQueue() {
    state.queue = buildQueue(state.appointments, state.current, Date.now(),
        state.consultMinutes ?? consultMinutes(state.appointments));
}

/**
 * Normally the WebSocket broadcast refreshes the screen after every change.
 * If the socket is down, fetch the list over REST so the doctor still sees the result.
 */
export async function syncIfOffline() {
    if (state.live?.isOpen()) return;
    const appointments = await api.list();
    const current = appointments
        .filter(a => a.status === "Called" && a.calledAt)
        .sort((a, b) => b.calledAt.localeCompare(a.calledAt))[0] ?? null;
    applySnapshot({ appointments, current });
}
