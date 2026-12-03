const dotenv = require("dotenv");

const env = process.env.NODE_ENV || "development";
dotenv.config({ path: `.env.${env}` });

if (env === "production") {
  const missing = ["MONGO_URI", "SESSION_SECRET", "APP_URL"].filter((name) => !process.env[name]?.trim());
  if (missing.length) throw new Error(`Faltan variables de producción: ${missing.join(", ")}`);
  if (new URL(process.env.APP_URL).protocol !== "https:") {
    throw new Error("APP_URL debe usar HTTPS en producción");
  }
}

module.exports = {
  env,
  port: process.env.PORT || 3000,
  mongoUri: process.env.MONGO_URI,
  sessionSecret: process.env.SESSION_SECRET,
  appUrl: process.env.APP_URL,
};
