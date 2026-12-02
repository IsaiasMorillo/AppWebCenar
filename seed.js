const { env } = require("./config/env"); // carga .env según NODE_ENV
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const connectDB = require("./config/database");
const User = require("./models/User");
const Config = require("./models/Config");
const CommerceType = require("./models/CommerceType");
const fs = require("fs");
const path = require("path");

// ---- Cambia estos datos a tu gusto ----
const ADMIN = {
  firstName: "Admin",
  lastName: "Principal",
  idCard: "00100000001",
  email: "admin@appcenar.com",
  username: "admin",
  password: process.env.SEED_ADMIN_PASSWORD || (env !== "production" ? "Admin123*" : undefined),
};

const TYPES = [
  { slug: "restaurantes", emoji: "🍔", color: "#FFB52E", name: "Restaurantes", description: "Comida preparada y a domicilio" },
  { slug: "supermercados", emoji: "🛒", color: "#9FE0F0", name: "Supermercados", description: "Víveres y productos del hogar" },
  { slug: "bebidas", emoji: "🍺", color: "#FFD27A", name: "Bebidas", description: "Licores, refrescos y agua" },
  { slug: "cafe", emoji: "☕", color: "#F3C9A5", name: "Café y postres", description: "Cafeterías, panaderías y repostería" },
  { slug: "farmacias", emoji: "💊", color: "#B8E6C9", name: "Farmacias", description: "Medicinas y cuidado personal" },
  { slug: "tiendas", emoji: "🛍️", color: "#F7B7C8", name: "Tiendas", description: "Variedad de productos" },
];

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

// ---------------------------------------

const run = async () => {
  await connectDB();

  // Admin
  const adminExists = await User.findOne({ role: "admin", username: ADMIN.username });
  if (!adminExists) {
    if (env === "production" && (!ADMIN.password || ADMIN.password.length < 12)) {
      throw new Error("Define SEED_ADMIN_PASSWORD con al menos 12 caracteres");
    }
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
    console.log(`Admin creado: ${ADMIN.username}`);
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

  await mongoose.disconnect();
  console.log("Seed terminado");
};

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
