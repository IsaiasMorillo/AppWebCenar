const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { runInNewContext } = require("node:vm");

process.env.NODE_ENV = "test";
process.env.APP_URL = "https://appcenar.example";
process.env.EMAIL_USER = "mailer@example.test";
const authService = require("../services/authService");
const controller = require("../controllers/authController");
const transporter = require("../config/mailer");
const emails = require("../services/emailService");
const { handlebars } = require("hbs");
const token = "a".repeat(64);
handlebars.registerPartial("icon", fs.readFileSync(path.join(__dirname, "../views/partials/icon.hbs"), "utf8"));
const activationView = handlebars.compile(fs.readFileSync(path.join(__dirname, "../views/auth/activation.hbs"), "utf8"));

for (const activated of [true, false]) {
  test(`activación ${activated ? "válida" : "inválida"} muestra el estado correcto sin iniciar sesión`, async (t) => {
    t.mock.method(authService, "activate", async (value) => {
      assert.equal(value, token);
      return activated;
    });
    const response = {
      headers: {},
      set(name, value) { this.headers[name] = value; return this; },
      status(value) { this.code = value; return this; },
      render(view, data) { this.view = view; this.data = data; },
    };
    await controller.getActivate({ params: { token } }, response, (error) => { throw error; });
    assert.equal(response.code, activated ? 200 : 400);
    assert.equal(response.view, "auth/activation");
    assert.equal(response.data.activated, activated);
    assert.equal(response.headers["Cache-Control"], "no-store");
    assert.equal(response.headers["Referrer-Policy"], "no-referrer");
    const html = activationView(response.data);
    assert.match(html, /href="\/login"/);
    assert.equal(html.includes('src="/js/activation.js"'), activated);
    assert.doesNotMatch(html, new RegExp(token));
    assert.match(html, activated ? /puedes cerrarla/ : /ya fue utilizado/);
  });
}

test("se intenta cerrar la pestaña una vez y un bloqueo del navegador no rompe la página", () => {
  const script = fs.readFileSync(path.join(__dirname, "../public/js/activation.js"), "utf8");
  let attempts = 0;
  runInNewContext(script, { window: { close() { attempts++; } } });
  assert.equal(attempts, 1);
  assert.doesNotThrow(() => runInNewContext(script, {
    window: { close() { throw new Error("Cierre bloqueado por el navegador"); } },
  }));
});

test("el correo de activación incluye diseño, botón y alternativa de texto con el mismo enlace", async (t) => {
  let message;
  t.mock.method(transporter, "sendMail", async (value) => { message = value; });
  await emails.sendActivationEmail("recipient@example.test", token);
  const link = `https://appcenar.example/activate/${token}`;
  assert.equal(message.to, "recipient@example.test");
  assert.equal(message.subject, "Activa tu cuenta en AppCenar");
  assert.ok(message.html.includes(`href="${link}"`));
  assert.ok(message.text.includes(link));
  assert.match(message.html, /Activar mi cuenta/);
  assert.match(message.html, /#42245b/);
  assert.match(message.html, /role="presentation"/);
  assert.match(message.html, /puedes ignorar este correo/);
  assert.doesNotMatch(message.html, /<script|<img|stylesheet/i);
});

test("el cambio de diseño no altera el correo de restablecimiento", async (t) => {
  let message;
  t.mock.method(transporter, "sendMail", async (value) => { message = value; });
  await emails.sendResetEmail("recipient@example.test", token);
  assert.equal(message.subject, "Restablece tu contraseña en AppCenar");
  assert.ok(message.html.includes(`https://appcenar.example/reset-password/${token}`));
  assert.match(message.html, /expira en 1 hora/);
});
