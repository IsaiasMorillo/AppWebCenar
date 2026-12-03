const assert = require("node:assert/strict");
const { test } = require("node:test");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const root = path.join(__dirname, "..");

test("Railway arranca sin dependencias de desarrollo y usa la versión probada de Node", () => {
  const pkg = require("../package.json");
  const lock = require("../package-lock.json");
  const railway = require("../railway.json");
  assert.equal(pkg.scripts.start, "node app.js");
  assert.equal(pkg.engines.node, "24.x");
  assert.deepEqual(lock.packages[""].engines, pkg.engines);
  assert.equal(railway.deploy.startCommand, "npm start");
  assert.equal(railway.deploy.healthcheckPath, "/healthz");
});

test("producción identifica variables ausentes y rechaza APP_URL sin HTTPS", () => {
  const run = (overrides) => spawnSync(process.execPath, ["-e", "require('./config/env')"], {
    cwd: root,
    env: {
      ...process.env, NODE_ENV: "production",
      MONGO_URI: "mongodb://127.0.0.1:27017/deploy_test",
      SESSION_SECRET: "test-only-secret", APP_URL: "https://example.test",
      ...overrides,
    },
    encoding: "utf8",
  });
  const missing = run({ MONGO_URI: "", SESSION_SECRET: "", APP_URL: "" });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Faltan variables de producción: MONGO_URI, SESSION_SECRET, APP_URL/);
  const insecure = run({ APP_URL: "http://example.test" });
  assert.equal(insecure.status, 1);
  assert.match(insecure.stderr, /APP_URL debe usar HTTPS/);
  assert.equal(run({}).status, 0);
});

test("SMTP usa TLS directo solo en 465", () => {
  for (const port of ["465", "587"]) {
    const result = spawnSync(process.execPath, [
      "-e", "console.log(require('./config/mailer').options.secure)",
    ], { cwd: root, env: { ...process.env, EMAIL_PORT: port }, encoding: "utf8" });
    assert.equal(result.status, 0);
    assert.equal(result.stdout.trim(), String(port === "465"));
  }
});
