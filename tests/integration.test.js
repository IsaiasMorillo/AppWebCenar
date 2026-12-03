const assert = require("node:assert/strict");
const { test } = require("node:test");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const net = require("node:net");
const mongoose = require("mongoose");
const User = require("../models/User");
const Order = require("../models/Order");
const CommerceType = require("../models/CommerceType");
const Product = require("../models/Product");
const Category = require("../models/Category");
const Favorite = require("../models/Favorite");
const Address = require("../models/Address");
const Config = require("../models/Config");
const orderService = require("../services/orderService");
const commerceTypeService = require("../services/commerceTypeService");
const categoryService = require("../services/categoryService");

test("pedidos e historial con MongoDB real", {
  skip: process.env.RUN_MONGO_TESTS !== "1",
  timeout: 120000,
}, async (t) => {
  const tempRoot = process.platform === "win32"
    ? path.join(process.env.LOCALAPPDATA, "Temp", "opencode")
    : os.tmpdir();
  fs.mkdirSync(tempRoot, { recursive: true });
  const dbpath = fs.mkdtempSync(path.join(tempRoot, "appcenar-test-"));
  const imageDirectory = `/uploads/${path.basename(dbpath)}`;
  const imagePath = path.join(__dirname, "../public", imageDirectory);
  fs.mkdirSync(imagePath, { recursive: true });
  for (const name of ["logo.png", "product.png"]) {
    fs.writeFileSync(path.join(imagePath, name), "test image");
  }
  t.after(() => fs.rmSync(imagePath, { recursive: true, force: true }));
  const server = net.createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  let startupError;
  const mongod = spawn("mongod", [
    "--dbpath", dbpath, "--port", String(port),
    "--bind_ip", "127.0.0.1", "--replSet", "appcenar-test",
  ], { stdio: "ignore" });
  mongod.on("error", (error) => { startupError = error; });
  const direct = new mongoose.mongo.MongoClient(
    `mongodb://127.0.0.1:${port}/?directConnection=true`,
    { serverSelectionTimeoutMS: 20000 }
  );
  t.after(async () => {
    await mongoose.disconnect();
    await direct.close();
    if (mongod.pid && mongod.exitCode === null) {
      const exited = once(mongod, "exit");
      mongod.kill();
      await exited;
    }
    fs.rmSync(dbpath, { recursive: true, force: true });
  });
  try {
    await direct.connect();
  } catch (error) {
    throw startupError || error;
  }
  await direct.db("admin").command({
    replSetInitiate: {
      _id: "appcenar-test",
      members: [{ _id: 0, host: `127.0.0.1:${port}` }],
    },
  });
  await mongoose.connect(`mongodb://127.0.0.1:${port}/appcenar_test?replicaSet=appcenar-test`);
  await Promise.all([User, Order, CommerceType, Category, Product, Favorite, Address, Config].map((model) => model.init()));

  const type = await CommerceType.create({ name: "Restaurantes", description: "Comida", icon: "/img/type.png" });
  const commerce = await User.create({
    role: "commerce", commerceName: "Comercio original", commerceType: type._id,
    email: "commerce@example.test", password: "test", isActive: true, logo: `${imageDirectory}/logo.png`,
  });
  const client = await User.create({ role: "client", email: "client@example.test", password: "test", isActive: true });
  const delivery = await User.create({ role: "delivery", email: "delivery@example.test", password: "test", isActive: true });
  const category = await Category.create({ commerce: commerce._id, name: "Comida", description: "Menú" });
  const product = await Product.create({
    commerce: commerce._id, category: category._id, name: "Producto",
    description: "Descripción", price: 100, image: `${imageDirectory}/product.png`,
  });
  const address = await Address.create({ client: client._id, name: "Casa", description: "Calle 1" });
  await Config.create({ itbis: 18 });
  const cart = { commerceId: String(commerce._id), productIds: [String(product._id)] };
  let order;

  await t.test("crear pedido guarda importes y copia del comercio", async () => {
    order = await orderService.createFromCart(client._id, cart, address._id);
    assert.equal(order.status, "pending");
    assert.equal(order.total, 118);
    assert.equal(order.commerceSnapshot.commerceName, commerce.commerceName);
    await assert.rejects(orderService.createFromCart(delivery._id, cart, address._id), /dirección válida/);
  });

  await t.test("un fallo al asignar revierte la reserva del delivery", async (t) => {
    t.mock.method(Order, "findOneAndUpdate", async () => { throw new Error("fallo simulado"); });
    await assert.rejects(orderService.assignDelivery(order._id, commerce._id), /fallo simulado/);
    assert.equal((await User.findById(delivery._id)).deliveryStatus, "available");
    assert.equal((await Order.findById(order._id)).status, "pending");
  });

  await t.test("no se elimina un tipo con pedidos pendientes", async () => {
    await assert.rejects(commerceTypeService.remove(type._id), /pedidos pendientes o en proceso/);
    assert.ok(await CommerceType.exists({ _id: type._id }));
    assert.ok(await Product.exists({ _id: product._id }));
  });

  await t.test("asignaciones concurrentes no duplican el delivery", async () => {
    const second = await orderService.createFromCart(client._id, cart, address._id);
    const results = await Promise.allSettled([
      orderService.assignDelivery(order._id, commerce._id),
      orderService.assignDelivery(second._id, commerce._id),
    ]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.match(results.find((r) => r.status === "rejected").reason.message, /No hay delivery disponible/);
    const assigned = await Order.findOne({ delivery: delivery._id, status: "in_progress" });
    assert.ok(assigned);
    assert.equal(await Order.countDocuments({ delivery: delivery._id, status: "in_progress" }), 1);
    assert.equal((await User.findById(delivery._id)).deliveryStatus, "busy");
    // Solo elimina el pedido de prueba que perdió la carrera.
    await Order.deleteOne({ status: "pending" });
    order = assigned;
  });

  await t.test("un fallo al liberar delivery revierte la entrega", async (t) => {
    t.mock.method(User, "updateOne", async () => { throw new Error("fallo simulado"); });
    await assert.rejects(orderService.completeOrder(order._id, delivery._id), /fallo simulado/);
    assert.equal((await Order.findById(order._id)).status, "in_progress");
    assert.equal((await User.findById(delivery._id)).deliveryStatus, "busy");
  });

  await t.test("solo el delivery asignado completa; luego se oculta la dirección", async () => {
    await assert.rejects(orderService.completeOrder(order._id, client._id), /no existe o ya fue completado/);
    assert.ok((await orderService.getForDelivery(order._id, delivery._id)).address);
    await orderService.completeOrder(order._id, delivery._id);
    assert.equal((await User.findById(delivery._id)).deliveryStatus, "available");
    assert.equal((await Order.findById(order._id)).status, "completed");
    assert.equal((await orderService.getForDelivery(order._id, delivery._id)).address, undefined);
    await assert.rejects(orderService.completeOrder(order._id, delivery._id), /ya fue completado/);
  });

  await t.test("se conserva el bloqueo de categorías con productos", async () => {
    await assert.rejects(categoryService.remove(category._id, commerce._id), /No se puede eliminar/);
  });

  await t.test("un fallo de borrado revierte también el respaldo y la cascada", async (t) => {
    await Order.updateOne({ _id: order._id }, { $unset: { commerceSnapshot: 1 } });
    t.mock.method(User, "deleteMany", async () => { throw new Error("fallo simulado"); });
    await assert.rejects(commerceTypeService.remove(type._id), /fallo simulado/);
    assert.ok(await Product.exists({ _id: product._id }));
    assert.ok(await CommerceType.exists({ _id: type._id }));
    assert.equal((await Order.findById(order._id).lean()).commerceSnapshot, undefined);
  });

  await t.test("eliminar tipo conserva pedidos antiguos y sus vistas", async () => {
    assert.equal(await commerceTypeService.remove(type._id), true);
    assert.equal(await User.exists({ _id: commerce._id }), null);
    assert.equal(await Product.exists({ _id: product._id }), null);
    assert.equal(await CommerceType.exists({ _id: type._id }), null);
    assert.equal(await Order.countDocuments(), 1);
    assert.equal(fs.existsSync(path.join(imagePath, "logo.png")), true);
    assert.equal(fs.existsSync(path.join(imagePath, "product.png")), true);
    for (const view of [
      await orderService.getForClient(order._id, client._id),
      await orderService.getForDelivery(order._id, delivery._id),
      ...(await orderService.listForClient(client._id)),
      ...(await orderService.listForDelivery(delivery._id)),
    ]) {
      assert.equal(view.commerce.commerceName, commerce.commerceName);
      assert.equal(view.commerce.logo, commerce.logo);
      assert.equal(view.items[0].image, product.image);
    }
  });

  await t.test("arranque real en producción, healthcheck, assets y sesión HTTPS", async (t) => {
    const bcrypt = require("bcryptjs");
    await User.updateOne({ _id: client._id }, { password: await bcrypt.hash("SmokeTest123*", 10) });
    const listener = net.createServer();
    listener.listen(0, "127.0.0.1");
    await once(listener, "listening");
    const appPort = listener.address().port;
    await new Promise((resolve) => listener.close(resolve));
    const app = spawn(process.execPath, ["app.js"], {
      cwd: process.env.SMOKE_APP_DIR || path.join(__dirname, ".."),
      env: {
        ...process.env, NODE_ENV: "production", PORT: String(appPort),
        MONGO_URI: `mongodb://127.0.0.1:${port}/appcenar_test?replicaSet=appcenar-test`,
        SESSION_SECRET: require("node:crypto").randomBytes(32).toString("hex"),
        APP_URL: "https://example.test", EMAIL_HOST: "127.0.0.1",
        EMAIL_PORT: "587", EMAIL_USER: "", EMAIL_PASS: "",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    t.after(async () => {
      if (app.exitCode === null) {
        const exited = once(app, "exit");
        app.kill();
        await exited;
      }
    });
    await new Promise((resolve, reject) => {
      let log = "";
      app.on("error", reject);
      app.stderr.on("data", (chunk) => { log += chunk; });
      app.stdout.on("data", (chunk) => {
        log += chunk;
        if (log.includes("Servidor en http://")) resolve();
      });
      app.on("exit", () => reject(new Error(`No arrancó producción: ${log}`)));
    });
    const base = `http://127.0.0.1:${appPort}`;
    const health = await fetch(`${base}/healthz`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: "ok" });
    assert.equal(health.headers.get("set-cookie"), null);
    const login = await fetch(`${base}/login`);
    assert.equal(login.status, 200);
    assert.match(await login.text(), /Qué bueno verte/);
    for (const asset of ["/css/styles.css", "/js/app.js", "/img/icons.svg", "/img/editorial/burger.jpg"]) {
      assert.equal((await fetch(base + asset)).status, 200, asset);
    }
    const guest = await fetch(`${base}/client`, { redirect: "manual" });
    assert.equal(guest.status, 302);
    assert.equal(guest.headers.get("location"), "/login");
    const authenticated = await fetch(`${base}/login`, {
      method: "POST", redirect: "manual",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Forwarded-Proto": "https" },
      body: new URLSearchParams({ identifier: client.email, password: "SmokeTest123*" }),
    });
    assert.equal(authenticated.status, 302);
    assert.equal(authenticated.headers.get("location"), "/client");
    const cookie = authenticated.headers.get("set-cookie");
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /Secure/);
    assert.match(cookie, /SameSite=Lax/);
    const home = await fetch(`${base}/client`, {
      redirect: "manual",
      headers: { Cookie: cookie.split(";")[0], "X-Forwarded-Proto": "https" },
    });
    assert.equal(home.status, 200);
    assert.match(await home.text(), /¿Qué se te antoja hoy/);
  });
});
