const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const isGuest = require("../middlewares/isGuest");
const orderView = require("../utils/orderView");

for (const role of ["client", "commerce", "delivery", "admin"]) {
  test(`un ${role} autenticado no vuelve al login`, () => {
    let destination;
    isGuest(
      { session: { user: { role } } },
      { redirect: (url) => { destination = url; } },
      () => assert.fail("No debe continuar hacia el login")
    );
    assert.equal(destination, `/${role}`);
  });
}

test("un visitante sin sesión puede acceder al login", () => {
  let continued = false;
  isGuest(
    { session: {} },
    { redirect: () => assert.fail("No debe redirigir al visitante") },
    () => { continued = true; }
  );
  assert.equal(continued, true);
});

test("el historial muestra el comercio eliminado desde su copia", () => {
  const order = {
    commerce: null,
    commerceSnapshot: { commerceName: "Comercio original", logo: "/uploads/logos/original.png" },
    status: "completed",
    items: [{ name: "Producto", price: 100 }],
    subtotal: 100,
    itbis: 18,
    total: 118,
    createdAt: new Date(),
  };
  const view = orderView(order);
  assert.deepEqual(view.commerce, order.commerceSnapshot);
  assert.equal(view.itemsCount, 1);
  assert.equal(view.totalLabel, "118.00");
  assert.equal(orderView({ ...order, commerceSnapshot: undefined }).commerce.commerceName, "Comercio eliminado");
});

test("QA tiene una plantilla con base y puerto propios", () => {
  const dotenv = require("dotenv");
  const config = dotenv.parse(fs.readFileSync(path.join(__dirname, "../.env.qa.example")));
  assert.equal(config.PORT, "3001");
  assert.equal(new URL(config.MONGO_URI).pathname, "/appcenar_qa");
  assert.equal(config.APP_URL, "http://localhost:3001");
  assert.equal(config.EMAIL_PASS, "");
});
