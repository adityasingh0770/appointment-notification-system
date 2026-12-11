import { callKey } from "../public/js/shared/call-key.js";

// Client receipts confirm rendering, never physical visibility or audibility.
export class DeliveryMonitor {
    screens = new Map();
    currentKey = null;
    appointmentNo = null;
    expected = new Set();

    connect(id, label, now = Date.now()) {
        this.screens.set(id, { id, label, online: true, lastSeen: now, soundEnabled: false });
        if (this.currentKey) this.expected.add(id);
        for (const [key, screen] of this.screens) {
            if (!screen.online && !this.expected.has(key) && now - screen.lastSeen > 10 * 60000) this.screens.delete(key);
        }
    }

    setCurrent(current) {
        const key = callKey(current);
        if (key === this.currentKey) return;
        this.currentKey = key;
        this.appointmentNo = current?.appointmentNo ?? null;
        this.expected = new Set(key ? [...this.screens.values()].filter(s => s.online).map(s => s.id) : []);
        for (const screen of this.screens.values()) {
            delete screen.sentAt;
            delete screen.confirmedAt;
            delete screen.latencyMs;
        }
    }

    sent(id, now = Date.now()) {
        const screen = this.screens.get(id);
        if (screen && this.currentKey && screen.sentAt === undefined) screen.sentAt = now;
    }

    acknowledge(id, key, soundEnabled, now = Date.now()) {
        const screen = this.screens.get(id);
        if (!screen?.online || !key || key !== this.currentKey || screen.sentAt === undefined) return false;
        screen.lastSeen = now;
        if (typeof soundEnabled === "boolean") screen.soundEnabled = soundEnabled;
        if (screen.confirmedAt !== undefined) return false;
        screen.confirmedAt = now;
        screen.latencyMs = Math.max(0, now - screen.sentAt);
        return true;
    }

    status(id, soundEnabled, now = Date.now()) {
        const screen = this.screens.get(id);
        if (screen) {
            screen.lastSeen = now;
            if (typeof soundEnabled === "boolean") screen.soundEnabled = soundEnabled;
        }
    }

    disconnect(id, now = Date.now()) {
        const screen = this.screens.get(id);
        if (screen) { screen.online = false; screen.lastSeen = now; }
    }

    report() {
        const screens = [...this.screens.values()].map(s => ({
            id: s.id, label: s.label, online: s.online, soundEnabled: s.soundEnabled,
            expected: this.expected.has(s.id), confirmed: this.expected.has(s.id) && s.confirmedAt !== undefined,
            confirmedAt: s.confirmedAt === undefined ? null : new Date(s.confirmedAt).toISOString(),
            latencyMs: s.latencyMs ?? null, lastSeen: new Date(s.lastSeen).toISOString()
        }));
        return {
            type: "delivery", callId: this.currentKey, appointmentNo: this.appointmentNo,
            totalExpected: this.expected.size, confirmed: screens.filter(s => s.confirmed).length,
            online: screens.filter(s => s.online).length, screens
        };
    }
}
