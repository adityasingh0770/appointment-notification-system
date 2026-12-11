// Click behaviour for the display screen (sound overlay and sound toggle).
import controlInstructions from "../js/shared/control-instructions.json" with { type: "json" };
import { control } from "dom-primitive-controller";
import { enableSound, disableSound, isSoundEnabled } from "./notify.js";

function updateSoundToggle() {
    const toggle = document.getElementById("soundToggle");
    const on = isSoundEnabled();
    toggle.textContent = on ? "🔊 Sound on" : "🔇 Sound off";
    toggle.setAttribute("aria-pressed", String(on));
}

function hideOverlay() {
    document.getElementById("soundOverlay").hidden = true;
}

const clickHandlers = {
    enableSound: () => { enableSound(); hideOverlay(); },
    dismissOverlay: () => hideOverlay(),
    toggleSound: () => (isSoundEnabled() ? disableSound() : enableSound())
};

export const actions = {
    onClick: (event) => {
        const button = control(event, controlInstructions);
        if (!button) return;
        clickHandlers[button.dataset.action]?.();
        updateSoundToggle();
    }
};

export default actions;
