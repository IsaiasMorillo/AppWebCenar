const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { handlebars } = require("hbs");
const root = path.join(__dirname, "..");
const views = path.join(root, "views");
for (const file of fs.readdirSync(path.join(views, "partials"))) {
  handlebars.registerPartial(path.basename(file, ".hbs"), fs.readFileSync(path.join(views, "partials", file), "utf8"));
}
const render = (file, data = {}) => handlebars.compile(fs.readFileSync(path.join(views, file), "utf8"))(data);
const product = { _id: "product", name: "Producto de prueba", priceLabel: "100.00", image: "/img/placeholder.svg" };
const commerce = { _id: "commerce", commerceName: "Comercio de prueba", logo: "/img/placeholder.svg", commerceType: "type" };
const order = { _id: "order", commerce, items: [product], statusLabel: "Pendiente", statusClass: "warning", totalLabel: "118.00", itemsCount: 1 };
const sample = {
  title: "Prueba", commerce, order, orders: [order], commerces: [commerce],
  types: [{ _id: "type", name: "Restaurantes", icon: "/img/placeholder.svg" }],
  categories: [{ _id: "category", name: "Menú", products: [product] }],
  cart: { items: [{ ...product, productId: product._id }], subtotalLabel: "100.00" },
  summary: { commerce, subtotalLabel: "100.00", itbis: 18, totalLabel: "118.00" },
  addresses: [{ _id: "address", name: "Casa", description: "Dirección de prueba" }],
  stats: { totalOrders: 12, todayOrders: 2, totalProducts: 8 },
};

test("todas las vistas se renderizan con y sin datos, incluidos los parciales nuevos", () => {
  for (const directory of ["auth", "client", "commerce", "delivery", "admin"]) {
    for (const file of fs.readdirSync(path.join(views, directory))) {
      for (const data of [{}, { ...sample, isEdit: true }]) {
        const html = render(`${directory}/${file}`, data);
        assert.ok(html.trim(), file);
        const page = render("layout.hbs", { ...data, body: html });
        assert.match(page, /id="main-content"/);
        assert.doesNotMatch(page, /\{\{[^}]+\}\}/);
      }
    }
  }
});

test("la navegación de cada rol solo muestra sus rutas", () => {
  for (const [role, flag] of [["client", "isClient"], ["commerce", "isCommerce"], ["delivery", "isDelivery"], ["admin", "isAdmin"]]) {
    const page = render("layout.hbs", { ...sample, user: { role }, [flag]: true });
    assert.match(page, new RegExp(`href="/${role}"`));
    for (const other of ["client", "commerce", "delivery", "admin"].filter((value) => value !== role)) {
      assert.doesNotMatch(page, new RegExp(`href="/${other}(?:/|")`));
    }
    assert.match(page, /aria-controls="app-nav"/);
    assert.match(page, /action="\/logout" method="POST"/);
  }
});

test("el catálogo conserva acciones y precios; no permite agregar un producto ya seleccionado", () => {
  const page = render("client/catalog.hbs", sample);
  assert.match(page, /action="\/client\/cart\/add\/product" method="POST"/);
  assert.match(page, /action="\/client\/cart\/remove\/product" method="POST"/);
  assert.match(page, /RD\$ 100\.00/);
  const selected = render("client/catalog.hbs", {
    ...sample, categories: [{ ...sample.categories[0], products: [{ ...product, inCart: true }] }],
  });
  assert.doesNotMatch(selected, /action="\/client\/cart\/add/);
  assert.match(selected, /En tu pedido/);
});

test("login y checkout conservan validación y acciones del servidor", () => {
  const login = render("auth/login.hbs");
  assert.match(login, /action="\/login" method="POST"/);
  assert.match(login, /name="identifier"[^>]*required/);
  assert.match(login, /name="password"[^>]*required/);
  const checkout = render("client/checkout.hbs", sample);
  assert.match(checkout, /name="addressId"[^>]*required/);
  assert.match(checkout, /id="orderBtn"[^>]*disabled/);
  assert.match(checkout, /action="\/client\/checkout" method="POST"/);
  assert.doesNotMatch(render("client/checkout.hbs", { ...sample, addresses: [] }), /id="orderBtn"/);
});

test("los iconos utilizados y los recursos visuales locales existen", () => {
  const sprite = fs.readFileSync(path.join(root, "public/img/icons.svg"), "utf8");
  const files = ["partials/navbar.hbs", "client/home.hbs", "client/catalog.hbs", "auth/login.hbs", "admin/dashboard.hbs"];
  for (const file of files) {
    for (const [, name] of fs.readFileSync(path.join(views, file), "utf8").matchAll(/icon name="([^"]+)"/g)) {
      assert.ok(sprite.includes(`id="${name}"`), name);
    }
  }
  for (const resource of ["css/styles.css", "js/app.js", "img/placeholder.svg", "img/editorial/burger.jpg", "img/editorial/table.jpg"]) {
    assert.ok(fs.statSync(path.join(root, "public", resource)).size > 0, resource);
  }
});

test("la búsqueda ignora tildes y la navegación activa usa la ruta más específica", () => {
  const { runInNewContext } = require("node:vm");
  let onInput;
  const search = { value: "", addEventListener: (_, callback) => { onInput = callback; } };
  const empty = { hidden: true };
  const categories = ["Café y postres", "Restaurantes"].map((name) => ({ dataset: { category: name }, hidden: false }));
  const links = ["/client", "/client/orders"].map((pathname) => ({
    pathname, active: false, attributes: {},
    classList: { add() {} },
    setAttribute(name, value) { this.attributes[name] = value; },
  }));
  const document = {
    querySelector: (selector) => selector === "[data-category-search]" ? search : empty,
    querySelectorAll: (selector) => {
      if (selector === ".sidebar-links .nav-link") return links;
      if (selector === "[data-category]") return categories;
      return [];
    },
    addEventListener() {},
  };
  runInNewContext(fs.readFileSync(path.join(root, "public/js/app.js"), "utf8"), {
    document, location: { pathname: "/client/orders/example" }, window: { addEventListener() {} },
  });
  assert.equal(links[0].attributes["aria-current"], undefined);
  assert.equal(links[1].attributes["aria-current"], "page");
  search.value = "cafe";
  onInput();
  assert.equal(categories[0].hidden, false);
  assert.equal(categories[1].hidden, true);
  assert.equal(empty.hidden, true);
  search.value = "inexistente";
  onInput();
  assert.ok(categories.every((category) => category.hidden));
  assert.equal(empty.hidden, false);
  search.value = "";
  onInput();
  assert.ok(categories.every((category) => !category.hidden));
});
