#!/usr/bin/env node
// Run the Firebase CLI as the project's release service account instead of a
// personal `firebase login` (which expires under Workspace session control).
//
//   node scripts/firebase-deployer.mjs deploy --only hosting --project <id>
//
// Key: FIREBASE_DEPLOYER_KEY, else C:\codesign\gcp-deployers\<project>-release-deployer.json
// (kept outside every repository). FIREBASE_DEPLOYER=personal skips the key
// and uses the personal login as before.
//
// The CLI prefers a signed-in user over GOOGLE_APPLICATION_CREDENTIALS, so the
// child gets an empty config folder (XDG_CONFIG_HOME): no stored login, the key
// is used. The personal login itself is left untouched.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const KEY_DIR = "C:\\codesign\\gcp-deployers";

function projectFromArgs() {
  let rcProjects = {};
  try {
    rcProjects = JSON.parse(fs.readFileSync(path.join(process.cwd(), ".firebaserc"), "utf8")).projects || {};
  } catch {
    // no .firebaserc: only an explicit --project works
  }
  let project;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--project" || args[i] === "-P") project = args[i + 1];
    else if (args[i].startsWith("--project=")) project = args[i].slice("--project=".length);
  }
  project = project || "default";
  // .firebaserc aliases (e.g. production -> yumie-8e60e) name the real project.
  return rcProjects[project] || (project === "default" ? undefined : project);
}

function run(env) {
  const isWindows = process.platform === "win32";
  const quote = (arg) => (/^[\w@%+=:,./\\-]+$/.test(arg) ? arg : `"${arg.replace(/"/g, '\\"')}"`);
  // The project's own firebase-tools (as `npx firebase` would pick), else the global one.
  const local = path.join(process.cwd(), "node_modules", ".bin", isWindows ? "firebase.cmd" : "firebase");
  const command = fs.existsSync(local) ? local : isWindows ? "firebase.cmd" : "firebase";
  const result = isWindows
    ? spawnSync([command, ...args].map(quote).join(" "), { stdio: "inherit", env, shell: true })
    : spawnSync(command, args, { stdio: "inherit", env });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

if (process.env.FIREBASE_DEPLOYER === "personal") {
  console.log("[firebase-deployer] FIREBASE_DEPLOYER=personal: using the personal firebase login.");
  process.exit(run(process.env));
}

const project = projectFromArgs();
const keyFile =
  process.env.FIREBASE_DEPLOYER_KEY ||
  (project ? path.join(KEY_DIR, `${project}-release-deployer.json`) : "");
if (!keyFile || !fs.existsSync(keyFile)) {
  console.error(
    `[firebase-deployer] Release service account key not found: ${keyFile || "(no project)"}\n` +
      "  Set FIREBASE_DEPLOYER_KEY, or FIREBASE_DEPLOYER=personal to use the personal firebase login.",
  );
  process.exit(1);
}

const configDir = fs.mkdtempSync(path.join(os.tmpdir(), "firebase-deployer-"));
let status = 1;
try {
  const email = JSON.parse(fs.readFileSync(keyFile, "utf8")).client_email;
  console.log(`[firebase-deployer] firebase ${args.join(" ")} as ${email}`);
  status = run({ ...process.env, GOOGLE_APPLICATION_CREDENTIALS: keyFile, XDG_CONFIG_HOME: configDir });
} finally {
  fs.rmSync(configDir, { recursive: true, force: true });
}
process.exit(status);
