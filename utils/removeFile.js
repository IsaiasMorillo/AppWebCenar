const fs = require("fs");
const path = require("path");

module.exports = (publicPath) => {
  if (!publicPath || !publicPath.startsWith("/uploads/")) return;
  fs.unlink(path.join(__dirname, "..", "public", publicPath), () => {});
};