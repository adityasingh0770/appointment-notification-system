// Display screen wiring: DOM events via dom-primitive-bindings, live state via ws-primitive-bindings.
import bindings from "./bindings.json" with { type: "json" };
import actions from "./actions.js";
import wsBindings from "./ws-bindings.json" with { type: "json" };
import wsActions from "./ws-actions.js";

import { bindEvents } from "dom-primitive-bindings";
import { connectLive } from "../js/shared/live-connection.js";

// Optional URL settings:
//   ?screen=Hall%20B  label for this screen when several displays are used
//   ?sound=off        silent screen: skip the "Enable sound" prompt
const params = new URLSearchParams(location.search);
if (params.get("screen")) document.getElementById("screenLabel").textContent = params.get("screen");
if (params.get("sound") === "off") document.getElementById("soundOverlay").hidden = true;

const clock = document.getElementById("clock");
const tick = () => { clock.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); };
tick();
setInterval(tick, 1000);

bindEvents("displayApp", bindings, actions);
connectLive(wsBindings, wsActions);
