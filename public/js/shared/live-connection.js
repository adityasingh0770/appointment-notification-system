// Opens the /ws WebSocket and routes its messages with ws-primitive-bindings.
// If the connection drops, it reconnects (1s, 2s, 4s ... up to 10s) and binds
// the same bindings/actions to the new socket. The server sends the full state
// on every connect, so screens recover by themselves after a refresh or outage.
import { bindWs } from "ws-primitive-bindings";

export function connectLive(bindings, actions) {
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const url = `${protocol}//${location.host}/ws`;
    let socket = null;
    let attempt = 0;

    const open = () => {
        socket = new WebSocket(url);
        bindWs(socket, bindings, actions);

        socket.addEventListener("open", () => { attempt = 0; });
        socket.addEventListener("close", () => {
            const delay = Math.min(1000 * 2 ** attempt, 10000);
            attempt += 1;
            setTimeout(open, delay);
        });
    };

    open();

    return {
        isOpen: () => socket?.readyState === WebSocket.OPEN
    };
}

export default connectLive;
