const CommerceType = require("../models/CommerceType");
const User = require("../models/User");
const Category = require("../models/Category");
const Product = require("../models/Product");
const Favorite = require("../models/Favorite");
const Order = require("../models/Order");
const removeFile = require("../utils/removeFile");
const mongoose = require("mongoose");
const ServiceError = require("../utils/ServiceError");

exports.listWithCount = async () => {
  const types = await CommerceType.find().sort({ name: 1 }).lean();
  const counts = await User.aggregate([
    { $match: { role: "commerce", commerceType: { $ne: null } } },
    { $group: { _id: "$commerceType", total: { $sum: 1 } } },
  ]);
  const map = new Map(counts.map((c) => [String(c._id), c.total]));
  return types.map((t) => ({ ...t, commercesCount: map.get(String(t._id)) || 0 }));
};

exports.getById = (id) => CommerceType.findById(id).lean();

exports.create = ({ name, description }, file) =>
  CommerceType.create({ name, description, icon: `/uploads/icons/${file.filename}` });

// Devuelve null si no existe
exports.update = async (id, { name, description }, file) => {
  const type = await CommerceType.findById(id);
  if (!type) return null;

  const oldIcon = type.icon;
  type.name = name;
  type.description = description;
  if (file) type.icon = `/uploads/icons/${file.filename}`;
  await type.save();

  if (file) removeFile(oldIcon); // el icono anterior ya no se usa
  return type;
};

// Conserva el historial y no interrumpe pedidos que todavía deben entregarse.
exports.remove = async (id) => {
  const removed = await mongoose.connection.transaction(async (session) => {
    const type = await CommerceType.findById(id).session(session);
    if (!type) return null;

    const commerces = await User.find({ role: "commerce", commerceType: id })
      .select("commerceName logo").session(session);
    const filter = { commerce: { $in: commerces.map((c) => c._id) } };
    if (await Order.exists({ ...filter, status: { $in: ["pending", "in_progress"] } }).session(session)) {
      throw new ServiceError("No se puede eliminar el tipo: hay pedidos pendientes o en proceso.");
    }

    // También respalda pedidos anteriores que todavía no tenían una copia del comercio.
    for (const commerce of commerces) {
      await Order.updateMany(
        { commerce: commerce._id },
        { $set: { commerceSnapshot: { commerceName: commerce.commerceName, logo: commerce.logo } } },
        { session }
      );
    }
    const products = await Product.find(filter).select("image").session(session);
    await Favorite.deleteMany(filter, { session });
    await Product.deleteMany(filter, { session });
    await Category.deleteMany(filter, { session });
    await User.deleteMany({ _id: filter.commerce }, { session });
    await type.deleteOne({ session });
    return { type, commerces, products };
  });
  if (!removed) return false;

  for (const commerce of removed.commerces) {
    if (!(await Order.exists({ "commerceSnapshot.logo": commerce.logo }))) removeFile(commerce.logo);
  }
  for (const product of removed.products) {
    if (!(await Order.exists({ "items.image": product.image }))) removeFile(product.image);
  }
  removeFile(removed.type.icon);
  return true;
};
