// Renders the display screen from a state snapshot.
// Every live update re-renders, so animations are added only to what changed:
// a newly shown appointment number, new people in "Up next", new status updates.
import { escapeHtml, formatTime } from "../js/shared/format.js";
import { buildQueue, formatEta } from "../js/shared/queue.js";

let lastState = null;               // kept so the screen can refresh wait estimates on a timer
const bilingual = () => document.body.classList.contains("bilingual");
const hi = text => (bilingual() ? `<span class="hi-line" lang="hi">${text}</span>` : "");

let shownKey;                       // id|calledAt of the appointment in the big panel
let seenQueueIds = null;            // ids shown in "Up next" at the previous render
let seenUpdateKeys = null;          // update keys shown at the previous render

/** Restarts a CSS animation class on an element. */
function replay(el, className) {
    el.classList.remove(className);
    void el.offsetWidth;
    el.classList.add(className);
}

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

    panel.classList.toggle("is-called", Boolean(current));
    panel.classList.toggle("is-done", !current && Boolean(lastCalled));
    const calling = current || !lastCalled;
    document.getElementById("nowLabel").textContent = calling ? "Now calling" : "Last called";
    document.getElementById("nowLabelHi").textContent = calling ? "अभी बुलाया जा रहा है" : "पिछला बुलाया गया";

    const key = shown ? `${shown.id}|${shown.calledAt}` : null;
    if (key !== shownKey) {
        replay(number, "number-in");
        replay(name, "name-in");
        shownKey = key;
    }

    if (!shown) {
        number.textContent = "—";
        name.textContent = "Please wait";
        note.innerHTML = `No appointment has been called yet.${hi("अभी तक किसी को नहीं बुलाया गया है।")}`;
        return;
    }

    number.textContent = shown.appointmentNo;
    name.textContent = shown.patientName;
    note.innerHTML = current
        ? `<span class="badge badge-called">Called</span> Please proceed to the doctor · ${formatTime(current.calledAt)}${hi("कृपया डॉक्टर के पास जाइए")}`
        : `<span class="badge badge-${shown.status.toLowerCase()}">${shown.status}</span> Please wait for the next call${hi("कृपया अगली पुकार की प्रतीक्षा करें")}`;
}

/** Waiting patients in calling order (priority first, skipped last) with estimated wait. */
function renderUpNext(queue) {
    const list = document.getElementById("upNext");
    const waiting = queue.slice(0, 6);
    const isNew = id => seenQueueIds !== null && !seenQueueIds.has(id);

    list.innerHTML = waiting.length
        ? waiting.map(a => `
            <li class="${isNew(a.id) ? "enter" : ""}">
              <span class="queue-no">#${a.appointmentNo}</span>
              <span class="queue-name">${escapeHtml(a.patientName)}${a.priority ? ` <span class="tag tag-priority" title="Priority">★</span>` : ""}</span>
              <span class="queue-eta">${formatEta(a.etaMinutes)}</span>
            </li>`).join("") +
          (queue.length > waiting.length ? `<li class="muted queue-more">+${queue.length - waiting.length} more waiting</li>` : "")
        : `<li class="muted">No one waiting${hi("कोई प्रतीक्षा में नहीं")}</li>`;

    seenQueueIds = new Set(waiting.map(a => a.id));
}

/** Latest status changes, newest first, built from each appointment's timestamps. */
function renderLatestUpdates(appointments) {
    const events = [];
    for (const a of appointments) {
        events.push({ at: a.createdAt, status: "Waiting", text: "registered", a });
        if (a.calledAt) events.push({ at: a.calledAt, status: "Called", text: "called", a });
        if (a.completedAt) events.push({ at: a.completedAt, status: "Completed", text: "completed", a });
        if (a.requeuedAt) events.push({ at: a.requeuedAt, status: "Waiting", text: "skipped, back in queue", a });
    }
    events.sort((x, y) => y.at.localeCompare(x.at));

    const top = events.slice(0, 6).map(e => ({ ...e, key: `${e.a.id}|${e.status}|${e.at}` }));
    const isNew = key => seenUpdateKeys !== null && !seenUpdateKeys.has(key);

    const list = document.getElementById("latestUpdates");
    list.innerHTML = top.length
        ? top.map(e => `
            <li class="${isNew(e.key) ? "enter" : ""}">
              <span class="badge badge-${e.status.toLowerCase()}">${e.status}</span>
              <span>#${e.a.appointmentNo} ${escapeHtml(e.a.patientName)} ${e.text}</span>
              <time>${formatTime(e.at)}</time>
            </li>`).join("")
        : `<li class="muted">No updates yet</li>`;

    seenUpdateKeys = new Set(top.map(e => e.key));
}

export function render(snapshot) {
    lastState = snapshot;
    const { appointments, current, lastCalled, consultMinutes } = snapshot;
    renderNowCalling(current, lastCalled);
    renderUpNext(buildQueue(appointments, current, Date.now(), consultMinutes ?? undefined));
    renderLatestUpdates(appointments);
}

/** Draws the last snapshot again (language switch, or to count wait estimates down). */
export function rerender() {
    if (lastState) render(lastState);
}

/** Gold sweep + ring around the panel when a new appointment is called. */
export function flashNowCalling() {
    const panel = document.getElementById("nowCalling");
    replay(panel, "flash");
    clearTimeout(flashNowCalling.timer);
    flashNowCalling.timer = setTimeout(() => panel.classList.remove("flash"), 3000);
}
