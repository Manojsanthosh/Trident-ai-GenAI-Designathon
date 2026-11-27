"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.prisma = void 0;
require("dotenv/config");
process.env.DATABASE_URL ||= "file:./dev.db";
const client_1 = require("@prisma/client");
exports.prisma = new client_1.PrismaClient();
