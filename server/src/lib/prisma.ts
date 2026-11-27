import "dotenv/config";
process.env.DATABASE_URL ||= "file:./dev.db";
import { PrismaClient } from "@prisma/client";
export const prisma = new PrismaClient();
