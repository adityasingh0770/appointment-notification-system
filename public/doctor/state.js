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
    activity: [], delivery: null, sessionExpired: false,
    live: null          // WebSocket handle from connectLive()
};

export function applySnapshot({ appointments, current, consultMinutes: minutes, activity, delivery }) {
    state.appointments = appointments;
    state.current = current;
    if (minutes) state.consultMinutes = minutes;
    if (activity) state.activity = activity;
    if (delivery) state.delivery = delivery;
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
    applySnapshot(await api.snapshot());
}
