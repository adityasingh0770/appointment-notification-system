// Click behaviour for the display screen (sound overlay and sound toggle).
import controlInstructions from "../js/shared/control-instructions.json" with { type: "json" };
import { control } from "dom-primitive-controller";
import { enableSound, disableSound, isSoundEnabled, isHindiOn, setHindi, hasHindiVoice } from "./notify.js";
import { rerender } from "./render.js";
import { reportScreenStatus } from "./ws-actions.js";

function updateSoundToggle() {
    const toggle = document.getElementById("soundToggle");
    const on = isSoundEnabled();
    toggle.textContent = on ? "🔊 Sound on" : "🔇 Sound off";
    toggle.setAttribute("aria-pressed", String(on));
}

/** English only, or English + Hindi (labels on screen and announcements). Remembered per screen. */
export function applyLanguage(hindiOn) {
    setHindi(hindiOn);
    localStorage.setItem("displayHindi", hindiOn ? "1" : "0");
    document.body.classList.toggle("bilingual", hindiOn);
    const toggle = document.getElementById("langToggle");
    toggle.textContent = hindiOn ? "EN + हिंदी" : "EN";
    toggle.setAttribute("aria-pressed", String(hindiOn));
    toggle.title = hindiOn && !hasHindiVoice()
        ? "Hindi labels on. This computer has no Hindi voice, so announcements stay in English."
        : "Show and announce in Hindi as well";
    rerender();
}

function hideOverlay() {
    document.getElementById("soundOverlay").hidden = true;
}

const clickHandlers = {
    enableSound: () => { enableSound(); hideOverlay(); },
    dismissOverlay: () => hideOverlay(),
    toggleSound: () => (isSoundEnabled() ? disableSound() : enableSound()),
    toggleLang: () => applyLanguage(!isHindiOn())
};

export const actions = {
    onClick: (event) => {
        const button = control(event, controlInstructions);
        if (!button) return;
        clickHandlers[button.dataset.action]?.();
        updateSoundToggle();
        reportScreenStatus();
    }
};

export default actions;
