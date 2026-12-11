// Display screen wiring: DOM events via dom-primitive-bindings, live state via ws-primitive-bindings.
import bindings from "./bindings.json" with { type: "json" };
import actions from "./actions.js";
import wsBindings from "./ws-bindings.json" with { type: "json" };
import wsActions from "./ws-actions.js";

import { bindEvents } from "dom-primitive-bindings";
import { connectLive } from "../js/shared/live-connection.js";
import { applyLanguage } from "./actions.js";
import { rerender } from "./render.js";
import { authorizeDisplay } from "./access.js";
import { connectionState } from "./ws-actions.js";

// Optional URL settings:
//   ?screen=Hall%20B  label for this screen when several displays are used
//   ?sound=off        silent screen: skip the "Enable sound" prompt
//   ?lang=hi          English + Hindi labels and announcements (or use the EN button)
const params = new URLSearchParams(location.search);
if (await authorizeDisplay()) {
    if (params.get("screen")) document.getElementById("screenLabel").textContent = params.get("screen");
    if (params.get("sound") === "off") document.getElementById("soundOverlay").hidden = true;
    applyLanguage(params.has("lang") ? params.get("lang") === "hi" : localStorage.getItem("displayHindi") === "1");

    const clock = document.getElementById("clock");
    const tick = () => { clock.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); };
    tick();
    setInterval(tick, 1000);
    setInterval(rerender, 30000); // wait estimates count down as time passes

    bindEvents("displayApp", bindings, actions);
    connectLive(wsBindings, wsActions, {
        role: "display",
        params: () => ({ screen: params.get("screen") || "Waiting area", screenId: sessionStorage.getItem("displayId") || "" }),
        shouldReconnect: () => !connectionState.expired
    });
}
