require("./config/env"); // carga .env según NODE_ENV
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const connectDB = require("./config/database");
const User = require("./models/User");
const Config = require("./models/Config");
const CommerceType = require("./models/CommerceType");
const Category = require("./models/Category");
const Product = require("./models/Product");
const Address = require("./models/Address");
const fs = require("fs");
const path = require("path");

// ---- Cambia estos datos a tu gusto ----
const ADMIN = {
  firstName: "Admin",
  lastName: "Principal",
  idCard: "00100000001",
  email: "admin@appcenar.com",
  username: "admin",
  password: "Admin123*",
};

const TYPES = [
  { slug: "restaurantes", emoji: "🍔", color: "#FFB52E", name: "Restaurantes", description: "Comida preparada y a domicilio" },
  { slug: "supermercados", emoji: "🛒", color: "#9FE0F0", name: "Supermercados", description: "Víveres y productos del hogar" },
  { slug: "bebidas", emoji: "🍺", color: "#FFD27A", name: "Bebidas", description: "Licores, refrescos y agua" },
  { slug: "cafe", emoji: "☕", color: "#F3C9A5", name: "Café y postres", description: "Cafeterías, panaderías y repostería" },
  { slug: "farmacias", emoji: "💊", color: "#B8E6C9", name: "Farmacias", description: "Medicinas y cuidado personal" },
  { slug: "tiendas", emoji: "🛍️", color: "#F7B7C8", name: "Tiendas", description: "Variedad de productos" },
];

const CLIENT = {
  firstName: "Carlos",
  lastName: "Cliente",
  phone: "8095550001",
  email: "cliente@appcenar.com",
  username: "cliente",
  password: "Cliente123*",
};

const DELIVERY = {
  firstName: "Diego",
  lastName: "Delivery",
  phone: "8095550002",
  email: "delivery@appcenar.com",
  username: "delivery",
  password: "Delivery123*",
};

const COMMERCE = {
  commerceName: "Pizzería Demo",
  phone: "8095550003",
  email: "comercio@appcenar.com",
  password: "Comercio123*",
  openingTime: "08:00",
  closingTime: "23:00",
  typeName: "Restaurantes", // debe existir en TYPES
  category: { name: "Pizzas", description: "Pizzas artesanales" },
  products: [
    { name: "Pizza de queso", description: "Masa fina con mozzarella", price: 450, emoji: "🍕", color: "#FFD27A" },
    { name: "Pizza pepperoni", description: "Pepperoni y queso", price: 550, emoji: "🍕", color: "#F7B7C8" },
    { name: "Refresco", description: "Lata de 355 ml", price: 80, emoji: "🥤", color: "#9FE0F0" },
  ],
};

// Crea public/img/types/<slug>.svg y devuelve la ruta pública
const makeIcon = ({ slug, emoji, color }) => {
  const dir = path.join(__dirname, "public", "img", "types");
  fs.mkdirSync(dir, { recursive: true });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
  <circle cx="64" cy="64" r="64" fill="${color}"/>
  <text x="64" y="64" font-size="64" text-anchor="middle" dominant-baseline="central">${emoji}</text>
</svg>`;
  fs.writeFileSync(path.join(dir, `${slug}.svg`), svg);
  return `/img/types/${slug}.svg`;
};

// Crea public/img/seed/<name>.svg (círculo o cuadrado con emoji) y devuelve la ruta pública
const makeImage = (name, emoji, color, round = false) => {
  const dir = path.join(__dirname, "public", "img", "seed");
  fs.mkdirSync(dir, { recursive: true });
  const shape = round
    ? `<circle cx="64" cy="64" r="64" fill="${color}"/>`
    : `<rect width="128" height="128" rx="20" fill="${color}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
  ${shape}
  <text x="64" y="64" font-size="64" text-anchor="middle" dominant-baseline="central">${emoji}</text>
</svg>`;
  fs.writeFileSync(path.join(dir, `${name}.svg`), svg);
  return `/img/seed/${name}.svg`;
};

// ---------------------------------------

const run = async () => {
  await connectDB();

  // Admin
  const adminExists = await User.findOne({ role: "admin", username: ADMIN.username });
  if (!adminExists) {
    await User.create({
      role: "admin",
      firstName: ADMIN.firstName,
      lastName: ADMIN.lastName,
      idCard: ADMIN.idCard,
      email: ADMIN.email,
      username: ADMIN.username,
      password: await bcrypt.hash(ADMIN.password, 10),
      isActive: true,
    });
    console.log(`Admin creado: ${ADMIN.username} / ${ADMIN.password}`);
  } else {
    console.log("Admin ya existía");
  }

  // Config (ITBIS 18%)
  const config = await Config.getConfig();
  console.log(`Config lista (ITBIS ${config.itbis}%)`);

  // Tipos de comercio
  for (const t of TYPES) {
  const icon = makeIcon(t);
  const exists = await CommerceType.findOne({ name: t.name });
  if (!exists) {
    await CommerceType.create({ name: t.name, description: t.description, icon });
    console.log(`Tipo creado: ${t.name}`);
  } else if (exists.icon.endsWith("default.png")) {
    exists.icon = icon; // arregla los tipos creados antes con el icono inexistente
    await exists.save();
    console.log(`Icono actualizado: ${t.name}`);
  }
}

// Cliente (con una dirección)
  let client = await User.findOne({ email: CLIENT.email });
  if (!client) {
    client = await User.create({
      role: "client",
      firstName: CLIENT.firstName,
      lastName: CLIENT.lastName,
      phone: CLIENT.phone,
      email: CLIENT.email,
      username: CLIENT.username,
      password: await bcrypt.hash(CLIENT.password, 10),
      photo: makeImage("client", "🙂", "#B8E6C9", true),
      isActive: true,
    });
    console.log(`Cliente creado: ${CLIENT.username} / ${CLIENT.password}`);
  }
  if (!(await Address.exists({ client: client._id }))) {
    await Address.create({ client: client._id, name: "Casa", description: "Calle Principal #1, Higüey" });
    console.log("Dirección del cliente creada");
  }

  // Delivery
  if (!(await User.exists({ email: DELIVERY.email }))) {
    await User.create({
      role: "delivery",
      firstName: DELIVERY.firstName,
      lastName: DELIVERY.lastName,
      phone: DELIVERY.phone,
      email: DELIVERY.email,
      username: DELIVERY.username,
      password: await bcrypt.hash(DELIVERY.password, 10),
      photo: makeImage("delivery", "🛵", "#FFB52E", true),
      deliveryStatus: "available",
      isActive: true,
    });
    console.log(`Delivery creado: ${DELIVERY.username} / ${DELIVERY.password}`);
  }

  // Comercio con categoría y productos
  let commerce = await User.findOne({ email: COMMERCE.email });
  if (!commerce) {
    const type = await CommerceType.findOne({ name: COMMERCE.typeName });
    commerce = await User.create({
      role: "commerce",
      commerceName: COMMERCE.commerceName,
      phone: COMMERCE.phone,
      email: COMMERCE.email,
      password: await bcrypt.hash(COMMERCE.password, 10),
      logo: makeImage("commerce", "🍕", "#F3C9A5"),
      openingTime: COMMERCE.openingTime,
      closingTime: COMMERCE.closingTime,
      commerceType: type._id,
      isActive: true,
    });
    console.log(`Comercio creado: ${COMMERCE.email} / ${COMMERCE.password}`);
  }

  let category = await Category.findOne({ commerce: commerce._id, name: COMMERCE.category.name });
  if (!category) {
    category = await Category.create({ ...COMMERCE.category, commerce: commerce._id });
  }

  for (const [i, p] of COMMERCE.products.entries()) {
    if (!(await Product.exists({ commerce: commerce._id, name: p.name }))) {
      await Product.create({
        name: p.name,
        description: p.description,
        price: p.price,
        image: makeImage(`product-${i + 1}`, p.emoji, p.color),
        category: category._id,
        commerce: commerce._id,
      });
      console.log(`Producto creado: ${p.name}`);
    }
  }

  await mongoose.disconnect();
  console.log("Seed terminado");
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});