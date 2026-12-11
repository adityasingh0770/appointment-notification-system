# Hosting the assessment project

The assessment specifies Node.js, HTML/CSS/JavaScript, JSON-file storage, and the registration/doctor and display interfaces. It does not prescribe a hosting provider or require a live URL. This deployment keeps the existing stack and uses one Node process, with HTTP and WebSockets on the same port.

## Current interview demo

The application is deployed at [appointment-notification-system-yuaw.onrender.com](https://appointment-notification-system-yuaw.onrender.com/). The Render Blueprint is named `aditya-appointment-demo`, and its Free Node service is `appointment-notification-system-yuaw`, sourced from this repository's `main` branch.

Open the [doctor console](https://appointment-notification-system-yuaw.onrender.com/doctor/) and sign in using `STAFF_PIN` from that service's **Environment** page. Then open the [display](https://appointment-notification-system-yuaw.onrender.com/display/) in the same browser, or use **Pair display** for another device. Do not publish the PIN with the demo link.

Deployment verification confirmed `/healthz` returns HTTP 200 with `{ "status": "ok" }`, hosted staff sign-in succeeds, both screens connect live, and the console reports the connected display. An unauthenticated appointment-list request returns HTTP 401. The demo starts with an empty queue.

The free service can sleep after inactivity, and its JSON data and sessions are lost when it restarts, redeploys or spins down. See the storage limits below before using the demo.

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
| Staff credential | A random `STAFF_PIN` generated privately by Render |
| Instances | One, matching the JSON-file write lock |
| Automatic redeploys | Off; deploy new commits manually when ready |

Render supplies `PORT` and `RENDER_EXTERNAL_URL`. The app uses the external HTTPS origin for QR links, Secure cookies and browser/WebSocket origin checks. Set `PUBLIC_BASE_URL` only to override it, such as for a custom domain.

After the deployment is Live:

1. Open `/healthz`; it should return `{ "status": "ok" }` without revealing patient data.
2. Open `/doctor/`. Copy `STAFF_PIN` from the service's Environment settings into the staff sign-in form. The generated secret is not stored in Git or printed in application logs.
3. Open `/display/` in the signed-in browser, or create a one-use pairing link for another browser/device.
4. Register fictional patients, call one, verify display confirmations, and open a private QR ticket.
5. Share the public application URL for the interview. Keep the staff credential separate from public links.

**Free-tier data limit:** Render's Free web service uses an ephemeral filesystem. Appointments, action history and session files are lost when the instance restarts, redeploys or spins down. A Free service can also take time to wake after inactivity. This configuration is an interview demo, not durable clinic storage. See [Render's Free limitations](https://render.com/docs/free).

Do not replace JSON-file storage with a database merely to work around the free tier; that would change the assessment's chosen storage requirement.

## Durable JSON-file hosting

For records that must survive host restarts, use a Node host with a persistent filesystem. On Render, this means a **paid** web-service plan and persistent disk. Changing to that plan incurs hosting charges; review and approve them before creating the resources. See [Render persistent disks](https://render.com/docs/disks).

Mount a disk at `/var/data`, change `APPOINTMENTS_FILE` to `/var/data/appointments.json`, and retain one service instance. Both the appointment JSON file and its adjacent `.access.json` session file then live on the mounted disk. Keep `STAFF_PIN` in the host's secret environment settings. The rest of the application and KeshavSoft integrations do not change.

## Local production smoke check

A production-only install needs the already-generated API and runtime packages, not the KeshavSoft generator development dependencies. The GitHub WebSocket dependency is pinned to the tested commit and fetched over HTTPS, so the build needs Git but no GitHub SSH key.

When verifying a deployment, check staff sign-in over HTTPS, `wss://` updates, display pairing, a private ticket and `/healthz`. A successful build alone does not establish that the application is Live.
