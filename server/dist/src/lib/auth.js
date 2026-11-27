"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sign = sign;
exports.auth = auth;
exports.allow = allow;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
function sign(user) { return jsonwebtoken_1.default.sign(user, process.env.JWT_SECRET || "development-only-secret", { expiresIn: "8h" }); }
function auth(req, res, next) { const token = req.headers.authorization?.replace(/^Bearer\s+/i, ""); if (!token)
    return res.status(401).json({ error: "Authentication required", code: "UNAUTHENTICATED" }); try {
    req.user = jsonwebtoken_1.default.verify(token, process.env.JWT_SECRET || "development-only-secret");
    next();
}
catch {
    return res.status(401).json({ error: "Session expired. Please sign in again.", code: "INVALID_TOKEN" });
} }
function allow(...roles) { return (req, res, next) => { if (!req.user)
    return res.status(401).json({ error: "Authentication required", code: "UNAUTHENTICATED" }); if (!roles.includes(req.user.role))
    return res.status(403).json({ error: "Access restricted", allowedRole: roles[0], code: "FORBIDDEN" }); next(); }; }
