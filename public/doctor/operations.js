import { escapeHtml, formatTime } from "../js/shared/format.js";

const labels = {
    register: "Registered", call: "Called", recall: "Recalled", complete: "Completed",
    skip: "Skipped", waiting: "Returned to waiting", edit: "Updated details", delete: "Removed", undo: "Undid previous action"
};

export function renderDelivery(delivery) {
    const summary = document.getElementById("deliverySummary");
    const list = document.getElementById("displayConnections");
    if (!delivery) { summary.textContent = "Waiting for display connections"; list.innerHTML = ""; return; }
    summary.textContent = delivery.callId
        ? delivery.totalExpected ? `#${delivery.appointmentNo} · ${delivery.confirmed}/${delivery.totalExpected} displays confirmed`
            : `#${delivery.appointmentNo} · No displays connected`
        : `${delivery.online} display${delivery.online === 1 ? "" : "s"} online · ready for the next call`;
    summary.classList.toggle("attention", Boolean(delivery.callId && (!delivery.totalExpected || delivery.confirmed < delivery.totalExpected)));
    list.innerHTML = delivery.screens.length ? delivery.screens.map(screen => `
        <li class="screen-row">
          <div><strong>${escapeHtml(screen.label)}</strong>
            <span class="muted">Last seen ${formatTime(screen.lastSeen)}</span></div>
          <div class="screen-result"><span class="badge ${screen.online ? "badge-completed" : "badge-waiting"}">${screen.online ? "Online" : "Offline"}</span>
            <span>${screen.confirmed ? `Confirmed · ${screen.latencyMs} ms` : screen.expected ? "Awaiting confirmation" : "Ready"}</span>
            <span class="muted">${screen.soundEnabled ? "Sound enabled" : "Sound off"}</span></div>
        </li>`).join("") : `<li class="muted">Open a display here, or use Pair display for another device.</li>`;
}

export function renderActivity(activity = []) {
    const list = document.getElementById("activityFeed");
    list.innerHTML = activity.length ? activity.map(event => `
        <li class="activity-row">
          <div><strong>${escapeHtml(labels[event.action] ?? event.action)} · #${event.appointmentNo}</strong>
            <span>${escapeHtml(event.patientName)}</span>
            <span class="muted">${formatTime(event.at)} · ${escapeHtml(event.actor)}</span></div>
          ${event.undoUntil && Date.parse(event.undoUntil) > Date.now() ? `<button type="button"
            class="btn btn-sm btn-secondary ks-control" data-action="undo" data-id="${event.appointmentId}"
            data-event="${event.id}" data-revision="${event.revision}" data-expires="${event.undoUntil}"
            aria-label="Undo ${escapeHtml(labels[event.action] ?? event.action)} appointment ${event.appointmentNo}">Undo</button>` : ""}
        </li>`).join("") : `<li class="muted">New actions appear here. Recent changes can be undone for 30 seconds.</li>`;
}

export function refreshUndoButtons() {
    for (const button of document.querySelectorAll("button[data-expires]")) {
        if (Date.parse(button.dataset.expires) <= Date.now()) { button.disabled = true; button.textContent = "Expired"; }
    }
}

export function showShare({ url, qrDataUrl, expiresAt }, title, note) {
    document.getElementById("shareTitle").textContent = title;
    document.getElementById("shareNote").textContent = note;
    const link = document.getElementById("shareUrl");
    link.value = url;
    const open = document.getElementById("shareOpen");
    open.href = url;
    const qr = document.getElementById("shareQr");
    qr.src = qrDataUrl;
    qr.alt = `QR code for ${title.toLowerCase()}`;
    document.getElementById("shareExpiry").textContent = `Expires ${new Date(expiresAt).toLocaleString()}`;
    const dialog = document.getElementById("shareDialog");
    if (!dialog.open) dialog.showModal();
}
