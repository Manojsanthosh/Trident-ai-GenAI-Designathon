import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";
export type SessionUser={id:string;name:string;email:string;role:string;hospitalId:string|null;patientRecordId:string|null;department:string|null};
declare global { namespace Express { interface Request { user?:SessionUser } } }
export function sign(user:SessionUser){return jwt.sign(user,process.env.JWT_SECRET||"development-only-secret",{expiresIn:"8h"});}
export function auth(req:Request,res:Response,next:NextFunction){const token=req.headers.authorization?.replace(/^Bearer\s+/i,"");if(!token)return res.status(401).json({error:"Authentication required",code:"UNAUTHENTICATED"});try{req.user=jwt.verify(token,process.env.JWT_SECRET||"development-only-secret") as SessionUser;next();}catch{return res.status(401).json({error:"Session expired. Please sign in again.",code:"INVALID_TOKEN"});}}
export function allow(...roles:string[]){return (req:Request,res:Response,next:NextFunction)=>{if(!req.user)return res.status(401).json({error:"Authentication required",code:"UNAUTHENTICATED"});if(!roles.includes(req.user.role))return res.status(403).json({error:"Access restricted",allowedRole:roles[0],code:"FORBIDDEN"});next();};}
