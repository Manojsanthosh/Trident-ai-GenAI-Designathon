const fs = require("node:fs");
const path = require("node:path");

const directory = path.join(process.cwd(), "prisma");
const database = path.join(directory, "dev.db");
fs.mkdirSync(directory, { recursive: true });
if (!fs.existsSync(database)) fs.closeSync(fs.openSync(database, "w"));
