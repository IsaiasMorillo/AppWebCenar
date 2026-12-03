const assert = require("node:assert/strict");
const { test } = require("node:test");
const isGuest = require("../middlewares/isGuest");

for (const role of ["client", "commerce", "delivery", "admin"]) {
  test(`login redirige al home del rol ${role} si ya hay sesión`, () => {
    let destination;
    isGuest(
      { session: { user: { _id: "test", role } } },
      { redirect: (url) => { destination = url; } },
      () => assert.fail("No debe mostrar el login a un usuario autenticado")
    );
    assert.equal(destination, `/${role}`);
  });
}

test("login permite acceder a un visitante sin sesión", () => {
  let continued = false;
  isGuest(
    { session: {} },
    { redirect: () => assert.fail("No debe redirigir a un visitante") },
    () => { continued = true; }
  );
  assert.equal(continued, true);
});
