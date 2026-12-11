# Hosting the assessment project

The assessment specifies Node.js, HTML/CSS/JavaScript, JSON-file storage, and the registration/doctor and display interfaces. It does not prescribe a hosting provider or require a live URL. This deployment keeps the existing stack and uses one Node process, with HTTP and WebSockets on the same port.

## Current interview demo

The application is deployed at [appointment-notification-system-yuaw.onrender.com](https://appointment-notification-system-yuaw.onrender.com/). The Render Blueprint is named `aditya-appointment-demo`, and its Free Node service is `appointment-notification-system-yuaw`, sourced from this repository's `main` branch.

Open the [doctor console](https://appointment-notification-system-yuaw.onrender.com/doctor/) and the [display](https://appointment-notification-system-yuaw.onrender.com/display/) directly on any browser or device. No sign-in or pairing is required. Anyone with the public URL can view and manage the queue, so use fictional patient details for this demo.

Deployment checks should confirm `/healthz` returns HTTP 200 with `{ "status": "ok" }`, both screens open directly and connect live, and the console reports the connected display. An appointment-list request without cookies should return HTTP 200.

The free service can sleep after inactivity, and its JSON data is lost when it restarts, redeploys or spins down. See the storage limits below before using the demo.

## Free Render interview demo

[Deploy this repository to Render](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2Fadityasingh0770%2Fappointment-notification-system)

The repository's `render.yaml` declares one **Free** Node.js web service. It creates no database or paid disk. Sign into your Render account, review that the service says Free, and deploy the Blueprint. An account or hosting-provider verification step must be completed by the account owner.

The Blueprint configures:

| Setting | Value |
| --- | --- |
| Source | This repository's `main` branch |
| Runtime | Node.js 22 |
| Build | `npm ci --omit=dev --ignore-scripts` |
| Start | `npm start` |
| Health check | `/healthz` |
| Data | `/tmp/clinic-data/appointments.json` |
| Instances | One, matching the JSON-file write lock |
| Automatic redeploys | Off; deploy new commits manually when ready |

Render supplies `PORT` and `RENDER_EXTERNAL_URL`. The app uses the external HTTPS origin for QR links and browser/WebSocket origin checks. Set `PUBLIC_BASE_URL` only to override it, such as for a custom domain.

After the deployment is Live:

1. Open `/healthz`; it should return `{ "status": "ok" }` without revealing patient data.
2. Open `/doctor/` directly to manage the queue.
3. Open `/display/` directly on each browser, TV or device.
4. Register fictional patients, call one, verify display confirmations, and open a private QR ticket.
5. Share the public application URL for the interview.

**Free-tier data limit:** Render's Free web service uses an ephemeral filesystem. Appointments and action history are lost when the instance restarts, redeploys or spins down. A Free service can also take time to wake after inactivity. This configuration is an interview demo, not durable clinic storage. See [Render's Free limitations](https://render.com/docs/free).

Do not replace JSON-file storage with a database merely to work around the free tier; that would change the assessment's chosen storage requirement.

## Durable JSON-file hosting

For records that must survive host restarts, use a Node host with a persistent filesystem. On Render, this means a **paid** web-service plan and persistent disk. Changing to that plan incurs hosting charges; review and approve them before creating the resources. See [Render persistent disks](https://render.com/docs/disks).

Mount a disk at `/var/data`, change `APPOINTMENTS_FILE` to `/var/data/appointments.json`, and retain one service instance. The appointment JSON file and its action history then live on the mounted disk. The application remains open to anyone with its URL; persistent storage does not add access control.

## Local production smoke check

A production-only install needs the already-generated API and runtime packages, not the KeshavSoft generator development dependencies. The GitHub WebSocket dependency is pinned to the tested commit and fetched over HTTPS, so the build needs Git but no GitHub SSH key.

When verifying a deployment, check direct doctor/display access over HTTPS, `wss://` updates, a private ticket and `/healthz`. A successful build alone does not establish that the application is Live.
