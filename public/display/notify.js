// Notification sound (Web Audio chime) + spoken announcement (Web Speech API).
// Both are browser APIs, so no audio files or extra packages are needed.

let audioContext = null;
let soundEnabled = false;

export const isSoundEnabled = () => soundEnabled;

/** Must run inside a click handler: browsers block audio until the user interacts. */
export function enableSound() {
    audioContext ??= new AudioContext();
    audioContext.resume();
    soundEnabled = true;
}

export function disableSound() {
    soundEnabled = false;
    window.speechSynthesis?.cancel();
}

/** Two-tone "ding-dong" chime. */
function playChime() {
    const now = audioContext.currentTime;
    [[880, 0], [660, 0.35]].forEach(([frequency, offset]) => {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.4, now + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.6);
        oscillator.connect(gain).connect(audioContext.destination);
        oscillator.start(now + offset);
        oscillator.stop(now + offset + 0.65);
    });
}

function speak(text) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
}

/** Chime, then read out the appointment number and patient name. */
export function announce(appointment) {
    if (!soundEnabled || !audioContext) return;
    playChime();
    setTimeout(() => {
        speak(`Appointment number ${appointment.appointmentNo}. ${appointment.patientName}, please proceed to the doctor.`);
    }, 1000);
}
