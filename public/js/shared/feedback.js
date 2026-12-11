// Shared visual feedback. Insert server/user text as text, never as HTML.
const timers = new WeakMap();

export function showNotice(message, kind = "success") {
    const host = document.querySelector("dialog[open] [data-notices]") || document.getElementById("notifications");
    if (!host) return;
    clearTimeout(timers.get(host));
    for (const channel of host.children) channel.replaceChildren();
    const channel = host.querySelector(`[data-notice="${kind === "error" ? "error" : "status"}"]`);
    const notice = document.createElement("div");
    notice.className = `notice notice-${kind}`;
    const icon = document.createElement("span");
    icon.className = "notice-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = kind === "error" ? "!" : kind === "info" ? "i" : "✓";
    const text = document.createElement("span");
    text.className = "notice-message";
    text.textContent = message;
    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.className = "notice-dismiss";
    dismiss.setAttribute("aria-label", "Dismiss notification");
    dismiss.textContent = "×";
    dismiss.addEventListener("click", () => { clearTimeout(timers.get(host)); notice.remove(); });
    notice.append(icon, text, dismiss);
    channel.append(notice);
    // Errors stay until dismissed so the operator has time to read them.
    if (kind !== "error") timers.set(host, setTimeout(() => notice.remove(), 5000));
}

export function showFormFeedback(message = "", kind = "error", field) {
    const form = document.getElementById("registerForm");
    for (const input of form.querySelectorAll('[aria-invalid="true"]')) {
        input.removeAttribute("aria-invalid");
        input.removeAttribute("aria-describedby");
    }
    const error = document.getElementById("formError");
    const status = document.getElementById("formStatus");
    error.replaceChildren(); status.replaceChildren();
    if (!message) return;
    const banner = document.createElement("p");
    banner.className = `form-feedback ${kind}`;
    const icon = document.createElement("span");
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = kind === "error" ? "!" : "✓";
    const text = document.createElement("span");
    text.textContent = message;
    banner.append(icon, text);
    (kind === "error" ? error : status).append(banner);
    if (field) {
        field.setAttribute("aria-invalid", "true");
        field.setAttribute("aria-describedby", "formError");
        field.focus();
    }
}

export function confirmAction({ title, message, confirmLabel, cancelLabel = "Cancel", danger = false, returnFocus }) {
    const dialog = document.getElementById("confirmDialog");
    if (dialog.open) return Promise.resolve(false);
    const origin = returnFocus || document.activeElement;
    const action = origin?.dataset.action;
    const appointment = origin?.dataset.id;
    dialog.querySelector("#confirmTitle").textContent = title;
    dialog.querySelector("#confirmMessage").textContent = message;
    const accept = dialog.querySelector("#confirmAccept");
    accept.textContent = confirmLabel;
    accept.className = `btn ${danger ? "btn-danger" : "btn-primary"}`;
    dialog.querySelector("#confirmCancel").textContent = cancelLabel;
    dialog.dataset.kind = danger ? "danger" : "info";
    dialog.returnValue = "cancel";
    return new Promise(resolve => {
        dialog.addEventListener("close", () => {
            resolve(dialog.returnValue === "accept");
            setTimeout(() => {
                const target = origin?.isConnected ? origin : [...document.querySelectorAll("button[data-action]")]
                    .find(button => button.dataset.action === action && button.dataset.id === appointment);
                if (target && !target.disabled) target.focus({ preventScroll: true });
            }, 0);
        }, { once: true });
        dialog.showModal();
    });
}
