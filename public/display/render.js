// Renders the display screen from a state snapshot.
import { escapeHtml, formatTime } from "../js/shared/format.js";

/**
 * Shows the currently called appointment. If the doctor has already completed it
 * and not called anyone new, keep showing that last appointment with its status.
 */
function renderNowCalling(current, lastCalled) {
    const panel = document.getElementById("nowCalling");
    const number = document.getElementById("callingNumber");
    const name = document.getElementById("callingName");
    const note = document.getElementById("callingNote");
    const shown = current ?? lastCalled;

    panel.classList.toggle("is-done", !current && Boolean(lastCalled));
    document.getElementById("nowLabel").textContent = current || !lastCalled ? "Now calling" : "Last called";

    if (!shown) {
        number.textContent = "—";
        name.textContent = "Please wait";
        note.textContent = "No appointment has been called yet.";
        return;
    }

    number.textContent = shown.appointmentNo;
    name.textContent = shown.patientName;
    note.innerHTML = current
        ? `<span class="badge badge-called">Called</span> Please proceed to the doctor · ${formatTime(current.calledAt)}`
        : `<span class="badge badge-${shown.status.toLowerCase()}">${shown.status}</span> Please wait for the next call`;
}

function renderUpNext(appointments) {
    const list = document.getElementById("upNext");
    const waiting = appointments.filter(a => a.status === "Waiting").slice(0, 6);
    list.innerHTML = waiting.length
        ? waiting.map(a => `<li><span class="queue-no">#${a.appointmentNo}</span>${escapeHtml(a.patientName)}</li>`).join("")
        : `<li class="muted">No one waiting</li>`;
}

/** Latest status changes, newest first, built from each appointment's timestamps. */
function renderLatestUpdates(appointments) {
    const events = [];
    for (const a of appointments) {
        events.push({ at: a.createdAt, status: "Waiting", text: "registered", a });
        if (a.calledAt) events.push({ at: a.calledAt, status: "Called", text: "called", a });
        if (a.completedAt) events.push({ at: a.completedAt, status: "Completed", text: "completed", a });
    }
    events.sort((x, y) => y.at.localeCompare(x.at));

    const list = document.getElementById("latestUpdates");
    list.innerHTML = events.length
        ? events.slice(0, 6).map(e => `
            <li>
              <span class="badge badge-${e.status.toLowerCase()}">${e.status}</span>
              <span>#${e.a.appointmentNo} ${escapeHtml(e.a.patientName)} ${e.text}</span>
              <time>${formatTime(e.at)}</time>
            </li>`).join("")
        : `<li class="muted">No updates yet</li>`;
}

export function render({ appointments, current, lastCalled }) {
    renderNowCalling(current, lastCalled);
    renderUpNext(appointments);
    renderLatestUpdates(appointments);
}

/** Short highlight animation when a new appointment is called. */
export function flashNowCalling() {
    const panel = document.getElementById("nowCalling");
    panel.classList.remove("flash");
    void panel.offsetWidth; // restart the CSS animation
    panel.classList.add("flash");
}
