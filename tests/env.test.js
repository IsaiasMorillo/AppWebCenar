const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { test } = require("node:test");
const path = require("node:path");

const production = {
  ...process.env,
  NODE_ENV: "production",
  MONGO_URI: "mongodb://database:27017/appcenar",
  SESSION_SECRET: "a".repeat(64),
  APP_URL: "https://app.example.com",
};

function loadConfig(overrides = {}) {
  return spawnSync(process.execPath, ["-e", 'require("./config/env")'], {
    cwd: path.join(__dirname, ".."),
    env: { ...production, ...overrides },
    encoding: "utf8",
  });
}

test("acepta las variables de producción", () => {
  const result = loadConfig();
  assert.equal(result.status, 0, result.stderr);
});

for (const name of ["MONGO_URI", "SESSION_SECRET", "APP_URL"]) {
  test(`rechaza ${name} vacía sin exponer secretos`, () => {
    const result = loadConfig({ [name]: "" });
    assert.notEqual(result.status, 0);
    assert.ok(result.stderr.includes(`Falta la variable de producción ${name}`));
    assert.ok(!result.stderr.includes(production.SESSION_SECRET));
  });
}

test("rechaza un secreto de sesión corto", () => {
  const result = loadConfig({ SESSION_SECRET: "corto" });
  assert.notEqual(result.status, 0);
  assert.ok(result.stderr.includes("al menos 32 caracteres"));
});

test("el inicio no depende de herramientas de desarrollo ni fuerza development", () => {
  assert.equal(require("../package.json").scripts.start, "node app.js");
});

test("Railway puede iniciar con npm run prod", () => {
  assert.equal(require("../package.json").scripts.prod, "npm start");
});
