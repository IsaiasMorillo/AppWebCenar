const assert = require("node:assert/strict");
const { test } = require("node:test");
const { spawnSync } = require("node:child_process");
const path = require("node:path");

for (const port of [465, 587]) {
  test(`SMTP ${port} configura TLS y tiempos de espera acotados`, () => {
    const result = spawnSync(process.execPath, [
      "-e", "const {secure,connectionTimeout,greetingTimeout,socketTimeout,dnsTimeout}=require('./config/mailer').options; console.log(JSON.stringify({secure,connectionTimeout,greetingTimeout,socketTimeout,dnsTimeout}))",
    ], {
      cwd: path.join(__dirname, ".."), encoding: "utf8",
      env: { ...process.env, EMAIL_PORT: String(port) },
    });
    assert.equal(result.status, 0);
    assert.deepEqual(JSON.parse(result.stdout), {
      secure: port === 465, connectionTimeout: 10000, greetingTimeout: 10000,
      socketTimeout: 20000, dnsTimeout: 10000,
    });
  });
}
