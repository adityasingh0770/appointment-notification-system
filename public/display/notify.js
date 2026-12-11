// Notification sound (Web Audio chime) + spoken announcement (Web Speech API).
// Both are browser APIs, so no audio files or extra packages are needed.

let audioContext = null;
let soundEnabled = false;
let hindi = false;   // also announce in Hindi (bilingual mode)
let speechTimer = null;
const chimeNodes = new Set();

export const isHindiOn = () => hindi;
export const setHindi = (on) => { hindi = on; };

/** A Hindi voice, if this computer has one. Voices load asynchronously, so look each time. */
const hindiVoice = () => window.speechSynthesis?.getVoices().find(v => v.lang.toLowerCase().startsWith("hi"));
export const hasHindiVoice = () => Boolean(hindiVoice());

export const isSoundEnabled = () => soundEnabled;

/** Must run inside a click handler: browsers block audio until the user interacts. */
export function enableSound() {
    audioContext ??= new AudioContext();
    audioContext.resume();
    soundEnabled = true;
}

export function disableSound() {
    soundEnabled = false;
    cancelAnnouncement();
}

/** Stop pending speech, a spoken announcement and any chime still playing. */
export function cancelAnnouncement() {
    clearTimeout(speechTimer);
    speechTimer = null;
    window.speechSynthesis?.cancel();
    for (const { oscillator, gain } of chimeNodes) {
        oscillator.stop();
        oscillator.disconnect();
        gain.disconnect();
    }
    chimeNodes.clear();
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
        const nodes = { oscillator, gain };
        chimeNodes.add(nodes);
        oscillator.onended = () => {
            chimeNodes.delete(nodes);
            oscillator.disconnect();
            gain.disconnect();
        };
        oscillator.start(now + offset);
        oscillator.stop(now + offset + 0.65);
    });
}

/** Speaks the lines one after another; [text, lang, voice?] each. */
function speak(lines) {
    if (!soundEnabled || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    for (const [text, lang, voice] of lines) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = lang;
        if (voice) utterance.voice = voice;
        utterance.rate = 0.9;
        window.speechSynthesis.speak(utterance);
    }
}

/**
 * Chime, then read out the appointment number and patient name, in English and,
 * in bilingual mode, again in Hindi (only if the computer has a Hindi voice).
 */
export function announce(appointment) {
    if (!soundEnabled || !audioContext) return;
    cancelAnnouncement();
    playChime();
    const { appointmentNo, patientName } = appointment;
    const lines = [[`Appointment number ${appointmentNo}. ${patientName}, please proceed to the doctor.`, "en-IN"]];
    const voice = hindi && hindiVoice();
    if (voice) lines.push([`अपॉइंटमेंट नंबर ${appointmentNo}. ${patientName}, कृपया डॉक्टर के पास जाइए।`, "hi-IN", voice]);
    speechTimer = setTimeout(() => {
        speechTimer = null;
        speak(lines);
    }, 1000);
}
