const dotenv = require("dotenv");

const env = process.env.NODE_ENV || "development";
dotenv.config({ path: `.env.${env}` });

if (env === "production") {
  for (const name of ["MONGO_URL", "SESSION_SECRET", "APP_URL"]) {
    if (!process.env[name]?.trim()) {
      throw new Error(`Falta la variable de producción ${name}`);
    }
  }
  if (process.env.SESSION_SECRET.length < 32) {
    throw new Error("SESSION_SECRET debe tener al menos 32 caracteres en producción");
  }
}

module.exports = {
  env,
  port: process.env.PORT || 3000,
  mongoUri: process.env.MONGO_URL,
  sessionSecret: process.env.SESSION_SECRET,
  appUrl: process.env.APP_URL,
};
