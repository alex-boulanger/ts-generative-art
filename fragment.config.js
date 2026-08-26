const path = require("node:path")

module.exports = {
  vite: {
    resolve: {
      alias: {
        "@": path.resolve("."),
      },
    },
  },
}
