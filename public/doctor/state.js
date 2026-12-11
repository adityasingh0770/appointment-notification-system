// The doctor screen's in-memory copy of the server state.
import { api } from "../js/shared/api.js";
import { render } from "./render.js";

export const state = {
    appointments: [],   // every appointment, sorted by appointment number
    current: null,      // the appointment currently called (latest calledAt)
    filter: "All",      // table filter: All | Waiting | Called | Completed
    live: null          // WebSocket handle from connectLive()
};

export function applySnapshot({ appointments, current }) {
    state.appointments = appointments;
    state.current = current;
    render(state);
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
