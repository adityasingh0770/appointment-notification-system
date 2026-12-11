export function showPairingMessage(message) {
    document.getElementById("displayApp").hidden = true;
    document.getElementById("pairingOverlay").hidden = false;
    document.getElementById("pairingMessage").textContent = message;
}

export async function authorizeDisplay() {
    try {
        const token = location.hash.slice(1);
        if (token) {
            const response = await fetch("/api/access/display", {
                method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token })
            });
            const body = await response.json();
            history.replaceState(null, "", location.pathname + location.search);
            if (!response.ok) throw new Error(body.error);
        }
        const { paired } = await fetch("/api/access/display-session").then(r => r.json());
        if (!paired) throw new Error("Open a pairing link created with Pair display in the doctor console.");
        document.getElementById("displayApp").hidden = false;
        return true;
    } catch (error) { showPairingMessage(error.message); return false; }
}
