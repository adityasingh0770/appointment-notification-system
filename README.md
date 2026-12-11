# Appointment Registration & Notification System

A small clinic queue system with three interfaces:

- **Registration / Doctor interface** (`/doctor/`): register a patient with name and mobile number, get an appointment number, see all appointments, call a patient, recall them, and mark them completed. Appointments are stored in a JSON file.
- **Display interface** (`/display/`): a waiting-room screen that shows the currently called appointment (number and patient name), who is next, and the latest status changes. It updates in real time and plays a chime plus a spoken announcement when a new appointment is called.
- **Private patient ticket** (`/ticket/#<token>`): a QR link showing only that appointment's number, position, estimated wait and live status. It never receives the clinic's patient list, names or mobile numbers.

The doctor console also includes **per-screen display confirmations**, **30-second Undo**, and a **persistent action history**. See the [interview walkthrough](docs/interview-demo.md) for a short demonstration.

Confirmations use accessible in-app dialogs with Cancel/Escape support. Validation appears next to the form, success notices are dismissible, and errors stay visible until dismissed. The interface keeps operational details in expandable panels.

**Repository:** https://github.com/adityasingh0770/appointment-notification-system

**Live demo:** [Home](https://appointment-notification-system-yuaw.onrender.com/) · [Doctor console](https://appointment-notification-system-yuaw.onrender.com/doctor/) · [Waiting-room display](https://appointment-notification-system-yuaw.onrender.com/display/)

The doctor console and display open directly in any browser or device. This public demo allows anyone with the URL to view and manage appointments; use fictional patient details.

Built with Node.js, plain HTML/CSS/JavaScript and KeshavSoft libraries (see [KeshavSoft libraries used](#keshavsoft-libraries-used)).

| Doctor interface | Display interface |
| --- | --- |
| ![Doctor interface](screenshots/doctor-interface.png) | ![Display interface](screenshots/display-interface.png) |

Earlier interface screenshots are in [`screenshots/`](screenshots/). The current interface uses a compact desktop table and appointment cards on phones.

**Hosting:** [Deploy the free interview demo to Render](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2Fadityasingh0770%2Fappointment-notification-system). See [deployment instructions and storage limits](docs/deployment.md). The free service's JSON data resets on host restarts; durable records need persistent disk storage.

---

## Installation and running

Requires **Node.js 20.6 or newer**, npm and Git. `npm install` fetches `ws-primitive-bindings` straight from GitHub because it is not published on npm.

```bash
git clone https://github.com/adityasingh0770/appointment-notification-system.git
cd appointment-notification-system
npm install
npm start
```

Then open:

| Screen | URL |
| --- | --- |
| Home (links to both screens) | http://localhost:3000/ |
| Registration / Doctor | http://localhost:3000/doctor/ |
| Display | http://localhost:3000/display/ |

Open the Display in a second window, another browser tab or a TV on the same network (`http://<your-PC-IP>:3000/display/`). It opens without a sound popup. Tap the small **Sound** button to enable announcements; browsers require a user interaction before playing audio.

**Direct access:** open `/doctor/` to manage the queue and `/display/` on each waiting-room screen. No PIN, account, or device pairing is required.

**Phone tickets:** open the doctor console using the computer's LAN address before generating a QR ticket, so the QR link is reachable from a phone on the same network. Alternatively set `PUBLIC_BASE_URL` to the reachable clinic URL. `localhost` on a patient's phone points to the phone itself. Keep the server terminal private and use HTTPS for a hosted installation.

Other commands:

```bash
npm test            # REST API, WebSocket and display-notification regression tests
npm run scaffold    # re-run the KeshavSoft JSON API Builder stages into scaffold/output (see below)
```

Settings, all optional:

| Setting | Default | Purpose |
| --- | --- | --- |
| `PORT` env var | `3000` | HTTP and WebSocket port |
| `APPOINTMENTS_FILE` env var | `data/appointments.json` | Location of the JSON data file |
| `PUBLIC_BASE_URL` env var | Render's `RENDER_EXTERNAL_URL`, otherwise request origin | Reachable origin used for QR links and browser/WebSocket origin checks |
| `/display/?screen=Hall%20B` | — | Label shown on a display, for clinics with several screens |

---

## How to use it

1. On the **Doctor** screen, enter the patient's name, 10-digit mobile number, age in whole years (0–120), and gender. Mark **Emergency** if applicable. Selecting **Female** reveals the optional **Pregnant** checkbox; choosing another gender clears it. Click **Register patient** to receive a sequential appointment number with status **Waiting**.
2. Click **Call** on a row, or **Call next** (it follows the queue order: priority first, skipped patients last). The appointment becomes **Called**. Every Display screen shows it immediately, flashes, chimes, and reads out "Appointment number 3. Arjun Reddy, please proceed to the doctor."
3. **Recall** calls the same patient again, so the display announces them again.
4. **Complete** (or **Mark completed**) sets the status to **Completed**. If another appointment is still Called, the display returns to it silently. Otherwise it shows the last called appointment with its latest status.
5. **Delete** removes an appointment after a confirmation. **Call again** re-calls a completed patient. The **Show** filter limits the table to one status.
6. Priority is calculated automatically: emergencies first; then seniors aged 60+ and pregnant female patients; then the regular queue. Patients within each group follow arrival order. The preview explains the priority before registration. **Skip** moves a no-show to the back of their group. The **Wait** column and the display's "Up next" list show the resulting queue order.
7. Expand **Display connections** to see which screens confirmed the current call, their connection status and sound setting. A screen going offline keeps its previous receipt visible. These are browser-reported confirmations; they do not verify the physical screen or speaker. Use Recall when you intentionally want a fresh announcement and fresh confirmations.
8. Open **More → QR ticket** on a patient row to generate a private link valid for 24 hours. The dialog supports opening, copying and printing it. **Replace ticket** revokes the old link. The patient can enable sound once and keep the page open for a turn announcement; no SMS service or mobile app is needed.
9. Expand **Activity & undo** to review registrations, calls, recalls, edits, skips, completions, removals and reversals. Use **Undo** within 30 seconds to restore the previous appointment state, including demographic and priority changes. Undo checks the event ID and revision, so it cannot overwrite a later change by another operator. A reversal stays in history; there is no redo. Removed appointments are hidden from the live queue but retained in the JSON file for history and undo.

---

## Architecture

```
Browser: Doctor (/doctor/)                         Browser: Display (/display/) × N
  dom-primitive-bindings  (DOM events)               dom-primitive-bindings (clicks)
  dom-primitive-controller (which button?)           ws-primitive-bindings  (WS messages)
  ws-primitive-bindings   (WS messages)              Web Audio chime + Speech announcement
        │  REST: POST/PUT/DELETE                            ▲
        ▼                                                   │ { type: "state", ... }
┌────────────────────────── Node.js server (app.js) ────────┴──────────────────┐
│ Hono app (generated by KeshavSoft JSON API Builder, then customised)          │
│                                                                                │
│  /api/v1/appointments ── end-points.js ── handlers/list|create|read|update|delete
│        │                                       │ read / write                  │
│        │                                       ▼                               │
│        │                             data/appointments.json                    │
│        ▼                                                                       │
│  broadcastAfterChange middleware ── realtime/socket-server.js (ws on /ws)      │
│        after every successful POST/PUT/DELETE → send full state to all screens │
│                                                                                │
│  /vendor/* → KeshavSoft browser packages from node_modules (allow-list)        │
│  /*        → public/ (HTML, CSS, JS)                                           │
└────────────────────────────────────────────────────────────────────────────────┘
```

### Data flow of a call

1. The doctor clicks **Call**. One delegated `click` listener on `#doctorApp` (dom-primitive-bindings) runs `actions.onClick`.
2. `dom-primitive-controller` uses `js/shared/control-instructions.json` (`closest(".ks-control")`) to find the button that was clicked. Its `data-action` and `data-id` say what to do.
3. The browser sends `PUT /api/v1/appointments/:id` with `{ "status": "Called" }`. The update handler sets `calledAt` and a unique `callId`, records the action, and atomically writes the JSON file.
4. The `broadcastAfterChange` middleware sees a successful write and sends `{ type: "state", appointments, current, lastCalled }` to every WebSocket client.
5. `ws-primitive-bindings` routes the role-specific messages to actions. Doctor consoles receive the full snapshot; displays receive a snapshot without mobile numbers or action history; each authenticated ticket socket receives only its own status. The display remembers each patient's call identity and announces only a new call or recall. Returning to an older call or undoing an action stays silent.
6. After a rendering opportunity, each display sends `displayAck` for the exact current call ID. The server rejects stale and duplicate receipts and reports `delivery` updates only to staff. Latency uses the server's send and receive times, so it does not depend on clocks matching across devices.

### Design decisions

- **Role-specific state.** Staff, displays and ticket holders receive different payloads. Each reconnect gets an authoritative snapshot for that role. Patient sockets must present their ticket token before receiving any data. This also covers recovery after refresh.
- **REST changes appointment data.** WebSockets carry role-specific snapshots, ticket subscriptions and display receipts. CRUD handlers remain independent of WebSockets; one middleware broadcasts after a successful mutation.
- **The current appointment** is the one with status `Called` and the latest `calledAt`. Calling a new patient does not complete the previous one automatically; the doctor marks it Completed. A recall refreshes `calledAt`, so it counts as a new call and is announced again.
- **No sound on page load.** The first snapshot after the display loads restores the screen silently, so refreshing a display does not repeat the last announcement.
- **Announcements follow the current call.** Muting, changing or completing the current call cancels pending speech and any active announcement. Rapid calls replace the previous announcement, so an earlier patient's name is not spoken after the display has moved on. A disconnect cancels the announcement too.
- **Atomic JSON writes.** `withWriteLock` serializes read/modify/write operations. `storage/appointments.js` writes a temporary file and renames it over the data file, so readers cannot observe a truncated write. An appointment and its history are saved together. Removed rows remain archived, preventing token-number reuse.
- **Ticket credentials.** Ticket tokens contain 32 random bytes, expire after 24 hours and travel in the URL fragment and the initial WebSocket subscription, rather than a server-visible query string. Only SHA-256 hashes of these tokens are stored. Reissuing a ticket invalidates the old link. Doctor and display access is open; the role-specific projections organize screen content and do not restrict access to the public doctor console.
- **Undo is a new event.** Before-images and revisions are stored inside the appointment's history. The server requires the exact latest event and revision within 30 seconds. It restores the old fields and appends a reversal instead of erasing history. Actions are labelled Staff; this is not a multi-user identity system.
- **Validation on both sides.** The name must be 2–60 characters (extra spaces are trimmed), mobile exactly 10 digits, age an integer from 0–120, and gender one of Female, Male, Other or Prefer not to say. Emergency and pregnancy are booleans; pregnancy requires Female. The server derives priority from these fields and rejects attempts to submit `priority` or `priorityRank`. Status stays Waiting, Called or Completed; IDs and timestamps are server-managed. Updating age or conditions recalculates priority.
- **Auto-reconnect.** If the server restarts, screens show "Reconnecting…", retry with backoff (1s → 10s) and resync automatically.
- **Prototype scope.** One Node process serves an open-access interview demo using fictional records. When HTTPS is terminated by a reverse proxy, set `PUBLIC_BASE_URL` to the external HTTPS origin for QR links and origin checks. The data file stays outside the public static directory.
- **Hosting health check.** `/healthz` verifies readable JSON and a writable data directory, returning only `ok` or `unavailable`. Render's public HTTPS URL is detected automatically; another reverse proxy can use `PUBLIC_BASE_URL`. See [deployment details](docs/deployment.md).

### Data model (`data/appointments.json`)

```json
{
  "id": 1797019513945,
  "appointmentNo": 3,
  "patientName": "Arjun Reddy",
  "age": 35,
  "gender": "Male",
  "emergency": false,
  "pregnant": false,
  "mobileNumber": "9000012345",
  "priority": false,
  "status": "Called",
  "createdAt": "2026-12-11T20:09:28.602Z",
  "calledAt": "2026-12-11T20:11:02.114Z",
  "completedAt": null
}
```

Two optional fields appear only after a skip: `requeuedAt` (when the patient was sent to the back of the queue) and `skipCount`. Older records without demographics continue to work, including any previously saved manual priority. New registrations require age and gender. Responses include the calculated `priorityRank` (2 emergency, 1 senior/pregnancy, 0 regular); display snapshots omit age, gender, mobile and condition fields.

New mutations also maintain `revision`, `history` and a unique `callId` for each call or recall. A ticket adds `{ hash, expiresAt }` under `ticket`; removal adds `deletedAt`. Staff responses omit token hashes and history before-images. Display responses additionally omit mobile numbers and the staff action feed. Old JSON rows work without a migration. Active staff/display session hashes are kept in `<APPOINTMENTS_FILE>.access.json`, which is ignored by Git. Sessions, tickets and action history survive a server restart; display receipts are live process state and are collected again after reconnecting.

### REST API (generated by JSON API Builder)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/v1/appointments` | List all appointments (ordered by number) |
| POST | `/api/v1/appointments` | Register `{ patientName, mobileNumber, age, gender, emergency?, pregnant? }` → 201 with calculated priority |
| GET | `/api/v1/appointments/:id` | Read one |
| PUT | `/api/v1/appointments/:id` | Update status or patient details (`patientName`, `mobileNumber`, `age`, `gender`, `emergency`, `pregnant`), or `{ "skip": true }`; priority is recalculated |
| DELETE | `/api/v1/appointments/:id` | Archive a row; GET/list return it as absent; a recent removal can be undone |
| POST | `/api/v1/appointments/:id/undo` | Restore `{ eventId, expectedRevision }` within 30 seconds; 409 for a conflict, 410 after expiry |
| POST | `/api/v1/appointments/:id/ticket` | Issue/reissue a private ticket; returns its URL, local QR image and expiry |
| GET | `/api/v1/activity` | Staff action feed, without stored before-images |
| GET | `/api/v1/state` | Staff snapshot, including action history, for REST recovery |

All `/api/v1/*` routes are available directly without cookies or a PIN. Cross-origin browser changes are rejected. `GET /api/ticket/status` accepts `Authorization: Bearer <ticket-token>` and returns only that ticket's status.

WebSocket: `ws://<host>/ws?role=staff|display|ticket`. Doctor consoles and displays connect directly without cookies. Doctor consoles receive `state` snapshots plus `delivery` updates. Displays receive `welcome` (screen ID) and redacted `state` snapshots, and send `displayAck` / `displayStatus`. Ticket clients first send `{ "type": "subscribeTicket", "token": "..." }` and then receive only `ticket` messages. A connected client may send `{ "type": "sync" }` for a fresh snapshot after any required ticket subscription. `queue` lists waiting patients in calling order with `position` and `etaMinutes`.

### Project layout

```
app.js                         server entry: Hono app, static files, /vendor, WebSocket (generated + customised)
api/                           REST API generated by JSON API Builder
  routes.js, v1/routes.js        route hooking (generated, unchanged)
  v1/appointments/end-points.js  generated CRUD wiring, extended with ticket and undo routes
  v1/appointments/handlers/      list / create / read / update / delete (generated, then customised)
  v1/appointments/rules.js       validation, status timestamps, data-file path, write lock (added)
  v1/appointments/history.js     revisions, before-images, undo guards and safe activity feed
storage/appointments.js        atomic JSON persistence and response field allow-lists
security/tokens.js             random private-ticket tokens and SHA-256 hashing
tickets/service.js             ticket issuance, local QR generation and private status projection
realtime/
  socket-server.js             ws server on /ws, heartbeat, broadcast middleware
  snapshot.js                  builds the { type: "state" } message
  delivery-monitor.js          per-screen receipts, stale/duplicate guards, live connection health
data/appointments.json         the JSON data store
public/
  index.html                   home page linking both screens
  css/styles.css
  js/shared/                   api.js (REST), live-connection.js (WS + reconnect), format.js, control-instructions.json,
                               queue.js (queue order + wait estimates; also imported by the server)
  doctor/                      index.html, main.js, bindings.json, actions.js, ws-bindings.json, ws-actions.js, state.js, render.js
  display/                     index.html, main.js, bindings.json, actions.js, ws-bindings.json, ws-actions.js, render.js, notify.js,
                               call-tracker.js (new calls versus previously seen calls)
  ticket/                      private patient page, bindings and actions; no patient list
scaffold/
  input/                       JSON API Builder specs: api.json, tree.json, ESTree templates, seed data
  scaffold.js                  runs the generator stages → scaffold/output
test/app.test.js               end-to-end tests
test/display.test.js           call detection, refresh recovery and audio cancellation regressions
test/workflow.test.js          access boundaries, QR tickets, undo, receipts and restart integration
test/workflow-rules.test.js    undo expiry, ticket expiry, call identity and receipt guards
docs/interview-demo.md         short demonstration and implementation talking points
screenshots/
```

Each page follows the KeshavSoft "3-file standard": `bindings.json` (which events exist), `actions.js` (what they do) and `main.js` (one `bindEvents` / `bindWs` call).

---

## KeshavSoft libraries used

| Library | Version | Source | Used for |
| --- | --- | --- | --- |
| [`json-api-builder-create-folders`](https://github.com/keshavsoft/json-api-builder-create-folders) | 1.2.1 | npm | Stage 1: create `api/v1/appointments/` folders from `tree.json` |
| [`json-api-builder-create-files`](https://github.com/keshavsoft/json-api-builder-create-files) | 1.3.1 | npm | Stage 2: create the route files |
| [`json-api-builder-insert-content`](https://github.com/keshavsoft/json-api-builder-insert-content) | 1.3.2 | npm | Stage 3: Hono boilerplate from ESTree JSON templates |
| [`json-api-builder-alter-content`](https://github.com/keshavsoft/json-api-builder-alter-content) | 1.6.1 | npm | Stage 4: hook `/api → /v1 → /appointments` routers |
| [`json-api-builder-create-app`](https://github.com/keshavsoft/json-api-builder-create-app) | 1.4.3 | npm | Stage 5: `app.js` with static serving and server start |
| [`json-api-builder-create-endpoints`](https://github.com/keshavsoft/json-api-builder-create-endpoints) | 1.7.1 | npm | Stage 6: **CRUD**: `end-points.js` plus `list/create/read/update/delete` handlers on `data/appointments.json` |
| `json-traversal-core` | 1.2.1 | npm (dependency of the stages above) | tree walking for stages 1–4 |
| [`dom-primitive-bindings`](https://github.com/keshavsoft/dom-primitive-bindings) | 1.9.1 | npm | **UI events**: one delegated listener per event type on each page container (`bindings.json` → `actions.js`) |
| [`dom-primitive-controller`](https://github.com/keshavsoft/dom-primitive-controller) | 1.1.1 | npm | **UI**: identifies which `.ks-control` button fired, from `control-instructions.json` |
| [`dom-primitive-engine`](https://github.com/keshavsoft/dom-primitive-engine) | 1.19.1 | npm | runs the controller's `closest` instruction |
| [`ws-primitive-bindings`](https://github.com/keshavsoft/ws-primitive-bindings) | 1.0.0 | GitHub (not on npm) | **Communication**: routes WebSocket `open` / `close` / `error` and `message` by `type` to actions (`ws-bindings.json` → `ws-actions.js`) |

How the JSON API Builder was used: `scaffold/input/` holds the specs (`api.json` declares the `appointments` resource and its five operations, and `tree.json` the router tree). `scaffold/scaffold.js` runs stages 1–6. The generated output was copied to the project root **once** and then customised (each changed file says so at the top). `npm run scaffold` writes to `scaffold/output/`, so re-running it never overwrites the customised code, and you can diff the two to see exactly what was generated and what was changed.

The browser loads the KeshavSoft packages without a bundler. `app.js` serves them from `node_modules` under `/vendor/<package>/` (allow-list only), and an import map in each HTML page resolves their bare imports (for example `dom-primitive-controller` → `dom-primitive-engine`).

### Other dependencies, and why

| Dependency | Why |
| --- | --- |
| `hono`, `@hono/node-server` | The web framework the JSON API Builder generates code for. `serve()` also returns the Node HTTP server that the WebSocket server attaches to. |
| `ws` | WebSocket **server** for Node.js. Node has no built-in WebSocket server, and the KeshavSoft `ws-primitive-bindings` package is browser/client-side only. |
| `@fontsource-variable/dm-sans` | The **DM Sans** font files (one variable `.woff2`). Served locally from `/vendor/` like the KeshavSoft packages, so a clinic display with no internet still gets the right font. No KeshavSoft package provides fonts. |
| [`qrcode`](https://github.com/soldair/node-qrcode) | Generates patient-ticket QR images locally, without sending the private link to an external QR service. I reviewed KeshavSoft's `QrCodePrint` example; it is a print-demo application using a barcode bundle, rather than a reusable Node QR-generation package. This small MIT-licensed library supplies that missing operation; the existing KeshavSoft CRUD, DOM and WebSocket integrations remain in use. |

Styling and animations are plain CSS in `public/css/styles.css`: no CSS or animation framework. The render code animates only what changed (a new row, a changed status, a new call, a changed count), so live updates don't replay animations across the whole screen, and everything respects the OS "reduce motion" setting.

Sound uses only browser APIs (Web Audio for the chime, `speechSynthesis` for the spoken announcement), so there are no audio files or audio libraries.

Also from **[`json-api-builder-orchestrator`](https://github.com/keshavsoft/json-api-builder-orchestrator)**: the ESTree templates in `scaffold/input/source-of-truth/templates/` (`routes.estree.json`, `end-points.estree.json`) come from its v3 test input, and `scaffold/scaffold.js` follows its `src/v3/index.js` stage order. Its published CLI (npm 1.2.3) crashes (see Debugging notes), so the stages are called directly instead of through `npx json-api-builder-orchestrator`.

### Explored but not used

- **`json-to-dom-table` / `json-renderers-build-table`**: config-driven table renderers. The appointments table needs per-row action buttons that depend on status, plus status badges, and these packages' configuration for that was unclear in the time available. The table is a short template in `doctor/render.js`, and its buttons still go through dom-primitive-bindings and dom-primitive-controller.
- **`appointment-notifier*`, `appointment-booking`**: complete KeshavSoft queue apps. I read them for context only and did not reuse their code, because rule 4 forbids a ready-made appointment application.

---

## Optional bonus features

| Bonus | Status |
| --- | --- |
| WebSocket-based real-time updates | Done: `/ws` with ws-primitive-bindings on the client |
| Audio announcements | Done: chime plus spoken "Appointment number N. Name, please proceed to the doctor." |
| Multiple display screens | Done: every connected display gets each broadcast; `?screen=` labels each one |
| Recovery of the current appointment after a browser refresh | Done: full state on connect; no repeated announcement on refresh; auto-reconnect after a server restart |

---

## Debugging notes (problems found and how they were fixed)

1. **The published orchestrator CLI crashes.** `npx json-api-builder-orchestrator` (1.2.3) fails with `SyntaxError: The requested module 'json-api-builder-create-files' does not provide an export named 'createFiles'`. Its `src/v2` imports named exports that the current stage packages only provide as default exports. **Fix:** call stages 1–6 directly with their default exports, the same way the orchestrator repo's newer `src/v3/index.js` does.
2. **The generated `app.js` calls `serve()` without importing it.** The `serve` import comes in with the `fs` file-sync strategy snippet, so an `api.json` without `strategies.fs` produces an app that crashes on start. **Fix:** import `serve` from `@hono/node-server` in `app.js`.
3. **The generated `package.json` lacks `hono` and a start script.** **Fix:** the project has its own `package.json`.
4. **`serveStatic({ root: './public' })` is relative to the working directory.** It 404s when started from another folder. **Fix:** absolute paths built from `import.meta.url`.
5. **`POST /api/v1/appointments/` returned 404 from the browser** (found while testing in the browser). Hono routes are strict about trailing slashes, and the client added one. **Fix:** `public/js/shared/api.js` calls the collection URL without a trailing slash.
6. **Every registration was broadcast twice** (found in the WebSocket smoke test). In Hono, `app.use("/x/*")` also matches `/x`, so registering the middleware for both paths ran it twice. **Fix:** register it once, on `/api/v1/appointments/*`.
7. **The browser kept running a stale `api.js` after the fix.** **Fix:** static files are served with `Cache-Control: no-cache` so browsers revalidate.
8. **dom-primitive-bindings v9 does no selector matching**, and its guard accepts bindings with exactly `{ event, action }`. **Fix:** each page has one binding per event type, and `dom-primitive-controller` identifies the clicked control. This is the documented bindings → controller → engine split.
9. **`ws-primitive-bindings` is not on npm** (`npm install` returns 404). **Fix:** it is installed from its GitHub repository over HTTPS. I checked that `npm ci` works from a clean cache with SSH disabled.
10. **The browser blocks autoplay.** The display starts quietly without a popup. Its small **Sound** button enables announcements after a user click.

---

## Extra features (beyond the brief)

Before adding these I looked at what clinic queue systems, vendor guides and open-source token-display projects offer, and picked four that fit a small JSON-file app without new dependencies. (I could not search Reddit: it blocks the search tool. The sources below are vendor and GitHub pages, so their claims are self-reported.)

| Feature | What it does | Why (source) |
| --- | --- | --- |
| **Estimated wait time** | Each waiting patient gets a queue position and an estimated wait: the rest of the current consultation plus a typical consultation per person ahead. The typical consultation is the **median** of the last 10 completed ones (`calledAt` → `completedAt`), ignoring any under a minute (mis-clicks); 5 min (or `CONSULT_MINUTES`) until there are at least 3 real ones. The doctor sees it in **Est. wait** and after registering; the display shows it in "Up next". Both count down every 30 s. | HotDoc's patient survey: most waiting-room frustration comes from not knowing the wait ([HotDoc](https://practices.hotdoc.com.au/?p=8348)). Queue tools show estimated waits for this reason ([Waitwhile](https://waitwhile.com/resources/healthcare-wait-times-queue-management-system), [Qtrac](https://qtrac.com/?p=3569)). |
| **Automatic priority** | Age and condition inputs determine queue order: emergency, then seniors 60+ and pregnant female patients, then regular arrivals. The doctor console shows the reasons; the display receives only the queue rank. | Commercial systems offer priority calling; this demo implements its own explicit queue policy. |
| **Skip / no-show** | **Skip** sends a called patient who did not come back to **Waiting**, at the back of the queue, and tags them "Skipped ×N". (A skipped priority patient goes to the back of the priority group, so still ahead of non-priority patients.) It does not add a status: the brief's Waiting / Called / Completed stay as they are; `requeuedAt` only changes the queue order. | Requeueing is a standard queue action ([Qmatic via Qminder's comparison](https://www.qminder.com/blog/queue-management/best-queue-management-system-and-software/)). |
| **English + Hindi display** | The **EN** button (or `?lang=hi`) adds Hindi labels on the display, and after the English announcement reads it again in Hindi. The setting is remembered per screen. If the computer has no Hindi voice, the Hindi announcement is skipped and the button says so. | Indian token-display hardware sells multi-language voice calling ([IndiaMART listing](https://m.indiamart.com/proddetail/token-display-systems-multi-language-voice-calling-19747925097.html)); Qmatic offers announcements in 50+ languages ([Qmatic](https://www.qmatic.com/products/voice-announcements)). |

How they are built:

- **One queue order everywhere.** `public/js/shared/queue.js` holds the ordering (priority first, then by registration time, or skip time for a skipped patient) and the wait estimate. The server imports it for the WebSocket snapshot, and both screens import the same file. So **Call next**, the doctor table and the display's "Up next" can't disagree.
- **Same patterns as the rest.** New buttons are `.ks-control` + `data-action` handled in `actions.js`. Server changes are in `rules.js` (`validatePatient`, `applySkip`) and the generated handlers.
- **Hindi voices:** Edge on Windows includes Microsoft online Hindi voices, and Chrome has "Google हिन्दी". Others may need a Hindi voice installed under Windows *Settings → Time & language → Speech*.

---

## Testing

`npm test` runs the server and display tests. The server tests start the real server on port 3987 with a temporary data file and check:

- sequential appointment numbers, trimmed input and saving to the JSON file
- validation errors (400) and unknown ids (404)
- call → recall → call another → complete, each pushed over the WebSocket with the right `current` and `lastCalled`
- read and delete
- both interfaces are served, and `/vendor` serves only allow-listed packages (including the DM Sans font)
- age/gender validation, emergency-first ordering, the 60-year senior boundary, pregnancy eligibility, and rejection of manually supplied priority
- skip sends a patient to the back of the queue as Waiting with `skipCount`; a Completed appointment cannot be skipped (409)
- wait estimates: consultations of 4, 6 and 20 minutes give a typical consultation of 6 minutes, and the queue's estimates follow from it; sub-minute consultations or fewer than 3 fall back to the default

Display regression tests also check silent refresh recovery (including older calls hidden behind the current patient), one announcement per new call or recall, silent fallback after completion/skip/delete, reconnect snapshots, muting before delayed speech, replacing rapid calls, stopping active speech and bilingual announcements. They use fake audio hardware and controlled timers, so they need no speakers or installed voices.

The workflow suite starts a separate server on port 3988 and checks direct doctor/display access without cookies, cross-origin mutation rejection, display payload redaction, private ticket payloads, QR image generation, token replacement/expiry, undo conflicts/expiry, live recovery after undoing removal, independent screen acknowledgements, stale receipts, disconnection and persistence across restart. All tests use temporary data, leaving `data/appointments.json` untouched.

The browser demonstration covers opening the two screens directly, two-screen confirmations, private ticket updates, completion and undo, and offline screen reporting.

## Open-source feature inspirations

- [xiboplayer-pwa](https://github.com/xiboplayer/xiboplayer-pwa): proof-of-play reporting inspired browser-reported display confirmations.
- [LOTTO](https://github.com/MattGeiger/lotto): personal queue-status QR links; [Nexo Events](https://github.com/nexo-tools/nexo-events): random ticket credentials with hashes at rest.
- [Health Hub](https://github.com/sorooshaghaei/health-hub): short undo windows for staff queue actions.

These are design references. The features here are implemented directly on the existing KeshavSoft-based application; no ready-made appointment application was imported.
