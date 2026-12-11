// One-time scaffolding script.
//
// Runs the KeshavSoft "JSON API Builder" stage packages in order to turn the
// JSON specs in ./input into a Hono REST API with JSON-file CRUD handlers.
//
// This is the same sequence as json-api-builder-orchestrator's src/v3/index.js.
// We call the stages directly because the published orchestrator (1.2.3) CLI
// imports named exports that its stage packages no longer provide (see README).
//
// Output goes to scaffold/output so re-running it never overwrites the
// customised server code in the project root.
//
//   npm run scaffold

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import createFolders from "json-api-builder-create-folders";
import createFiles from "json-api-builder-create-files";
import insertContent from "json-api-builder-insert-content";
import hookRoutes from "json-api-builder-alter-content";
import buildApp from "json-api-builder-create-app";
import { createEndpoints } from "json-api-builder-create-endpoints";

const clientRoot = path.dirname(fileURLToPath(import.meta.url));
const outputRoot = path.join(clientRoot, "output");
const sourceRoot = path.join(clientRoot, "input", "source-of-truth");
const templatePath = path.join(sourceRoot, "templates");

const tree = JSON.parse(fs.readFileSync(path.join(sourceRoot, "tree.json"), "utf8"));

fs.rmSync(outputRoot, { recursive: true, force: true });

createFolders({ tree, outputRoot });                 // Stage 1: api/, api/v1/, api/v1/appointments/
createFiles({ tree, outputRoot });                   // Stage 2: empty routes.js / end-points.js
insertContent({ tree, outputRoot, templatePath });   // Stage 3: Hono boilerplate from ESTree JSON
hookRoutes({ tree, outputRoot, sourceRoot });        // Stage 4: app.route("/v1", ...) wiring
buildApp({ clientRoot, outputRoot });                // Stage 5: app.js + static serving + server start
const { generated } = createEndpoints({ clientRoot, outputRoot }); // Stage 6: CRUD handlers + data file

console.log("Scaffold generated at:", outputRoot);
for (const file of generated) console.log("  endpoint router:", path.relative(clientRoot, file));
