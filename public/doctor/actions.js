// Behaviour for the doctor console. bindings.json maps each DOM event to one of these.
import controlInstructions from "../js/shared/control-instructions.json" with { type: "json" };
import { control } from "dom-primitive-controller";
import { api } from "../js/shared/api.js";
import { state, syncIfOffline, applySnapshot } from "./state.js";

const NAME_MIN = 2;
const MOBILE_PATTERN = /^[0-9]{10}$/;

function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => { toast.hidden = true; }, 4000);
}

/** Briefly shakes an invalid field and focuses it. */
function shake(input) {
    input.classList.remove("shake");
    void input.offsetWidth; // restart the animation
    input.classList.add("shake");
    input.addEventListener("animationend", () => input.classList.remove("shake"), { once: true });
    input.focus();
}

function setFormMessage(text, kind) {
    const el = document.getElementById("formMessage");
    el.textContent = text;
    el.className = `form-message ${kind ?? ""}`;
}

// Each click action receives the appointment id from the button's data-id.
const clickHandlers = {
    call: id => api.setStatus(id, "Called"),
    recall: id => api.setStatus(id, "Called"),       // refreshes calledAt -> display re-announces
    complete: id => api.setStatus(id, "Completed"),
    delete: id => {
        const item = state.appointments.find(a => String(a.id) === String(id));
        const label = item ? `#${item.appointmentNo} (${item.patientName})` : "this appointment";
        if (!confirm(`Delete appointment ${label}? This cannot be undone.`)) return null;
        return api.remove(id);
    },
    callNext: () => {
        const next = state.appointments.find(a => a.status === "Waiting");
        return next ? api.setStatus(next.id, "Called") : null;
    }
};

export const actions = {
    // Register form
    onSubmit: async (event) => {
        if (event.target.id !== "registerForm") return;
        event.preventDefault();

        const form = event.target;
        const patientName = form.patientName.value.trim();
        const mobileNumber = form.mobileNumber.value.trim();

        if (patientName.length < NAME_MIN) {
            shake(form.patientName);
            return setFormMessage("Please enter the patient's name.", "error");
        }
        if (!MOBILE_PATTERN.test(mobileNumber)) {
            shake(form.mobileNumber);
            return setFormMessage("Mobile number must be 10 digits.", "error");
        }

        const submit = form.querySelector("button[type=submit]");
        submit.disabled = true;
        try {
            const created = await api.register(patientName, mobileNumber);
            setFormMessage(`Registered ${created.patientName} — appointment #${created.appointmentNo}`, "success");
            form.reset();
            form.patientName.focus();
            await syncIfOffline();
        } catch (error) {
            setFormMessage(error.message, "error");
        } finally {
            submit.disabled = false;
        }
    },

    // Every button: dom-primitive-controller finds the .ks-control that was clicked.
    onClick: async (event) => {
        const button = control(event, controlInstructions);
        if (!button) return;

        const { action, id } = button.dataset;
        const handler = clickHandlers[action];
        if (!handler) return;

        button.disabled = true;
        try {
            const pending = handler(id);
            if (pending) {
                await pending;
                await syncIfOffline();
            }
        } catch (error) {
            showToast(error.message);
        } finally {
            button.disabled = false;
        }
    },

    // Status filter above the table
    onChange: (event) => {
        if (event.target.id !== "statusFilter") return;
        state.filter = event.target.value;
        applySnapshot(state);
    },

    // Keep the mobile field digits-only while typing
    onInput: (event) => {
        const input = event.target;
        if (input.name !== "mobileNumber") return;
        const digits = input.value.replace(/\D/g, "").slice(0, 10);
        if (digits !== input.value) input.value = digits;
    }
};

export default actions;
