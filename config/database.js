const mongoose = require("mongoose");
const { mongoUri, env } = require("./env");

const connectDB = async () => {
  try {
    await mongoose.connect(mongoUri);
    if (env === "production") {
      const hello = await mongoose.connection.db.admin().command({ hello: 1 });
      if (!hello.setName && hello.msg !== "isdbgrid") {
        throw new Error("Producción requiere MongoDB Atlas o un replica set para las transacciones");
      }
    }
    console.log(`MongoDB conectado: ${mongoose.connection.name}`);
  } catch (error) {
    console.error("Error conectando a MongoDB:", error.message);
    process.exit(1);
  }
};

module.exports = connectDB;
