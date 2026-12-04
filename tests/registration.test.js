const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const net = require("node:net");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const mongoose = require("mongoose");
const User = require("../models/User");
const CommerceType = require("../models/CommerceType");

const freePort = async () => {
  const server = net.createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
};

test("registro, correo de activación y login por HTTP en QA aislado", {
  skip: process.env.RUN_REGISTRATION_TESTS !== "1",
  timeout: 120000,
}, async (t) => {
  const temp = process.platform === "win32" ? path.join(process.env.LOCALAPPDATA, "Temp/opencode") : os.tmpdir();
  fs.mkdirSync(temp, { recursive: true });
  const directory = fs.mkdtempSync(path.join(temp, "appcenar-registration-"));
  const appDirectory = path.join(directory, "app");
  const databaseDirectory = path.join(directory, "db");
  fs.mkdirSync(appDirectory);
  fs.mkdirSync(databaseDirectory);
  const root = path.join(__dirname, "..");
  for (const name of ["app.js", "package.json", "config", "controllers", "middlewares", "models", "routes", "services", "utils", "views", "public"]) {
    fs.cpSync(path.join(root, name), path.join(appDirectory, name), {
      recursive: true,
      filter: (source) => !source.split(path.sep).includes("uploads"),
    });
  }
  fs.symlinkSync(path.join(root, "node_modules"), path.join(appDirectory, "node_modules"), process.platform === "win32" ? "junction" : "dir");

  const messages = [];
  const smtpSockets = new Set();
  let smtpMode = "accept";
  const smtp = net.createServer((socket) => {
    smtpSockets.add(socket);
    socket.on("close", () => smtpSockets.delete(socket));
    socket.on("error", () => {});
    if (smtpMode === "stall") return;
    socket.write("220 qa.local ESMTP\r\n");
    let buffer = "", message = "", inData = false, authenticating = false;
    socket.on("data", (chunk) => {
      buffer += chunk.toString();
      while (buffer.includes("\r\n")) {
        const end = buffer.indexOf("\r\n");
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (inData) {
          if (line === ".") {
            messages.push(message.replace(/=\r\n/g, ""));
            message = "";
            inData = false;
            socket.write("250 2.0.0 Accepted\r\n");
          } else message += `${line}\r\n`;
        } else if (authenticating) {
          authenticating = false;
          socket.write("235 Authentication successful\r\n");
        } else if (/^(EHLO|HELO)/i.test(line)) {
          socket.write("250-qa.local\r\n250 AUTH PLAIN\r\n");
        } else if (/^AUTH PLAIN/i.test(line)) {
          if (line.split(" ").length > 2) socket.write("235 Authentication successful\r\n");
          else { authenticating = true; socket.write("334 \r\n"); }
        } else if (/^DATA/i.test(line)) {
          inData = true;
          socket.write("354 End with a single dot\r\n");
        } else if (/^QUIT/i.test(line)) socket.end("221 Bye\r\n");
        else socket.write("250 OK\r\n");
      }
    });
  });
  smtp.listen(0, "127.0.0.1");
  await once(smtp, "listening");
  const mongoPort = await freePort();
  const appPort = await freePort();
  const mongo = spawn("mongod", ["--dbpath", databaseDirectory, "--port", String(mongoPort), "--bind_ip", "127.0.0.1"], { stdio: "ignore" });
  let startupError;
  mongo.on("error", (error) => { startupError = error; });
  let app;
  let appLog = "";
  t.after(async () => {
    if (app?.pid && app.exitCode === null) {
      const exited = once(app, "exit");
      app.kill();
      await exited;
    }
    for (const socket of smtpSockets) socket.destroy();
    await new Promise((resolve) => smtp.close(resolve));
    await mongoose.disconnect();
    if (mongo.pid && mongo.exitCode === null) {
      const exited = once(mongo, "exit");
      mongo.kill();
      await exited;
    }
    fs.rmSync(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });
  const mongoUri = `mongodb://127.0.0.1:${mongoPort}/registration_qa`;
  try { await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 15000 }); }
  catch (error) { throw startupError || error; }
  await Promise.all([User.init(), CommerceType.init()]);
  const type = await CommerceType.create({ name: "Restaurantes", description: "QA", icon: "/img/placeholder.svg" });
  const base = `http://127.0.0.1:${appPort}`;
  app = spawn(process.execPath, ["app.js"], {
    cwd: appDirectory,
    env: {
      ...process.env, NODE_ENV: "qa", PORT: String(appPort), MONGO_URI: mongoUri,
      SESSION_SECRET: require("node:crypto").randomBytes(32).toString("hex"), APP_URL: base,
      EMAIL_HOST: "127.0.0.1", EMAIL_PORT: String(smtp.address().port),
      EMAIL_USER: "smtp@example.test", EMAIL_PASS: "test-only",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  await new Promise((resolve, reject) => {
    app.on("error", reject);
    app.stderr.on("data", (chunk) => { appLog += chunk; });
    app.stdout.on("data", (chunk) => {
      appLog += chunk;
      if (appLog.includes("Servidor en http://")) resolve();
    });
    app.on("exit", () => reject(new Error(`No arrancó el entorno de prueba: ${appLog}`)));
  });

  const post = (url, body, cookie = "") => fetch(base + url, {
    method: "POST", body, redirect: "manual", headers: cookie ? { Cookie: cookie } : {},
    signal: AbortSignal.timeout(15000),
  });
  const cookieOf = (response) => response.headers.get("set-cookie")?.split(";")[0] || "";
  const registration = (role, email) => {
    const form = new FormData();
    const fields = role === "commerce"
      ? { commerceName: "Comercio QA", openingTime: "08:00", closingTime: "22:00", commerceType: String(type._id) }
      : { firstName: "Persona", lastName: "QA", role, username: email.split("@")[0] };
    for (const [key, value] of Object.entries({ ...fields, email, phone: "8090000000", password: "Test123*", confirmPassword: "Test123*" })) form.set(key, value);
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/YQAAAAASUVORK5CYII=", "base64");
    form.set(role === "commerce" ? "logo" : "photo", new Blob([png], { type: "image/png" }), "qa.png");
    return form;
  };

  for (const role of ["client", "delivery", "commerce"]) {
    await t.test(`${role}: registro, recepción SMTP, activación y login`, async () => {
      const email = `${role}@example.test`;
      const result = await post(role === "commerce" ? "/register-commerce" : "/register", registration(role, email));
      assert.equal(result.status, 302);
      assert.equal(result.headers.get("location"), "/login");
      const user = await User.findOne({ email }).lean();
      assert.equal(user.isActive, false);
      assert.notEqual(user.password, "Test123*");
      const mail = messages.at(-1);
      assert.match(mail, new RegExp(`/activate/${user.activationToken}`));
      assert.match(mail, /multipart\/alternative/);

      const inactive = await post("/login", new URLSearchParams({ identifier: email, password: "Test123*" }));
      assert.equal(inactive.headers.get("location"), "/login");
      const inactivePage = await fetch(`${base}/login`, { headers: { Cookie: cookieOf(inactive) } });
      assert.match(await inactivePage.text(), /cuenta está inactiva/);

      const activated = await fetch(`${base}/activate/${user.activationToken}`, { redirect: "manual" });
      assert.equal(activated.status, 200);
      assert.equal(activated.headers.get("cache-control"), "no-store");
      assert.match(await activated.text(), /Tu cuenta ya está activa/);
      assert.equal((await User.findById(user._id)).isActive, true);
      assert.equal((await User.findById(user._id)).activationToken, undefined);
      const reused = await fetch(`${base}/activate/${user.activationToken}`, { redirect: "manual" });
      assert.equal(reused.status, 400);
      const reusedPage = await reused.text();
      assert.match(reusedPage, /ya fue utilizado/);
      assert.doesNotMatch(reusedPage, /src="\/js\/activation\.js"/);
      const login = await post("/login", new URLSearchParams({ identifier: role === "commerce" ? email : user.username, password: "Test123*" }));
      assert.equal(login.status, 302);
      assert.equal(login.headers.get("location"), `/${role}`);
      const cookie = cookieOf(login);
      const home = await fetch(`${base}/${role}`, { headers: { Cookie: cookie } });
      assert.equal(home.status, 200);
      const loginAgain = await fetch(`${base}/login`, { redirect: "manual", headers: { Cookie: cookie } });
      assert.equal(loginAgain.headers.get("location"), `/${role}`);
      const logout = await post("/logout", new URLSearchParams(), cookie);
      assert.equal(logout.headers.get("location"), "/login");
    });
  }
  assert.equal(messages.length, 3);

  await t.test("correo duplicado y contraseñas distintas se rechazan sin enviar otro mensaje", async () => {
    const duplicate = await post("/register", registration("client", "client@example.test"));
    assert.equal(duplicate.headers.get("location"), "/register");
    const duplicatePage = await fetch(`${base}/register`, { headers: { Cookie: cookieOf(duplicate) } });
    assert.match(await duplicatePage.text(), /Ya existe un usuario con ese correo/);
    const invalid = registration("client", "invalid@example.test");
    invalid.set("confirmPassword", "OtraClave123*");
    const result = await post("/register", invalid);
    assert.equal(result.headers.get("location"), "/register");
    const page = await fetch(`${base}/register`, { headers: { Cookie: cookieOf(result) } });
    assert.match(await page.text(), /Las contraseñas no coinciden/);
    assert.equal(await User.exists({ email: "invalid@example.test" }), null);
    assert.equal(messages.length, 3);
  });

  await t.test("un SMTP que no responde no deja el registro esperando indefinidamente", async () => {
    smtpMode = "stall";
    const started = Date.now();
    const result = await post("/register", registration("client", "timeout@example.test"));
    assert.ok(Date.now() - started < 15000);
    assert.equal(result.status, 302);
    assert.equal(result.headers.get("location"), "/register");
    assert.equal(await User.exists({ email: "timeout@example.test" }), null);
    const page = await fetch(`${base}/register`, { headers: { Cookie: cookieOf(result) } });
    assert.match(await page.text(), /No pudimos enviar el correo de activación/);
    assert.match(appLog, /No se pudo enviar la activación: ETIMEDOUT/);
  });

  await t.test("se puede reintentar el registro cuando el SMTP vuelve a responder", async () => {
    smtpMode = "accept";
    const result = await post("/register", registration("client", "timeout@example.test"));
    assert.equal(result.headers.get("location"), "/login");
    assert.ok(await User.exists({ email: "timeout@example.test", isActive: false }));
    assert.equal(messages.length, 4);
  });
});
