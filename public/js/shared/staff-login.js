import { bindEvents } from "dom-primitive-bindings";

export function showStaffLogin(message = "") {
    document.getElementById("doctorApp").hidden = true;
    document.getElementById("staffLogin").hidden = false;
    document.getElementById("loginMessage").textContent = message;
}

export async function requireStaff() {
    bindEvents("staffLogin", [{ event: "submit", action: "signIn" }], {
        signIn: async event => {
            event.preventDefault();
            const button = event.target.querySelector("button");
            button.disabled = true;
            try {
                const response = await fetch("/api/access/login", {
                    method: "POST", headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ pin: event.target.pin.value })
                });
                const body = await response.json();
                if (!response.ok) throw new Error(body.error);
                location.reload();
            } catch (error) {
                document.getElementById("loginMessage").textContent = error.message;
            } finally { button.disabled = false; }
        }
    });
    const session = await fetch("/api/access/session").then(r => r.json()).catch(() => ({ authenticated: false }));
    if (!session.authenticated) { showStaffLogin(); return false; }
    document.getElementById("doctorApp").hidden = false;
    return true;
}
