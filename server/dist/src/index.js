"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const zod_1 = require("zod");
const prisma_1 = require("./lib/prisma");
const auth_1 = require("./lib/auth");
const sanitize_1 = require("./services/sanitize");
const gemini_1 = require("./services/gemini");
const risk_1 = require("./services/risk");
const modelCard_1 = require("./lib/modelCard");
const app = (0, express_1.default)();
app.use((0, helmet_1.default)());
app.use((0, cors_1.default)({ origin: "http://localhost:5173" }));
app.use(express_1.default.json({ limit: "1mb" }));
app.use("/api/auth", (0, express_rate_limit_1.default)({ windowMs: 15 * 60 * 1000, limit: 100 }));
const audit = async (user, action, patientId, metadata) => prisma_1.prisma.auditEvent.create({ data: { patientId, actorId: user?.id || null, actorName: user?.name || "System", actorRole: user?.role || "SYSTEM", action, metadata: metadata ? JSON.stringify(metadata) : null } });
const includes = { assignedDoctor: { select: { id: true, name: true, specialisation: true } }, hospital: { select: { id: true, name: true, city: true } }, appointments: { orderBy: { date: "asc" }, take: 1 }, aiReport: true, medications: true, interventions: true, auditEvents: { orderBy: { ts: "asc" } } };
const pageSchema = zod_1.z.object({ page: zod_1.z.coerce.number().int().positive().default(1), limit: zod_1.z.coerce.number().int().min(1).max(100).default(20), search: zod_1.z.string().optional(), department: zod_1.z.string().optional(), riskBand: zod_1.z.string().optional(), status: zod_1.z.string().optional() });
app.post("/api/auth/login", async (req, res, next) => { try {
    const body = zod_1.z.object({ email: zod_1.z.string().email(), password: zod_1.z.string().min(1) }).parse(req.body);
    const user = await prisma_1.prisma.user.findUnique({ where: { email: body.email } });
    if (!user || !user.active || !(await bcryptjs_1.default.compare(body.password, user.passwordHash)))
        return res.status(401).json({ error: "Email or password is incorrect", code: "INVALID_CREDENTIALS" });
    const session = { id: user.id, name: user.name, email: user.email, role: user.role, hospitalId: user.hospitalId, patientRecordId: user.patientRecordId, department: user.department };
    res.json({ token: (0, auth_1.sign)(session), user: session });
}
catch (e) {
    next(e);
} });
app.get("/api/auth/me", auth_1.auth, (req, res) => res.json({ user: req.user }));
app.use("/api", auth_1.auth);
app.get("/api/patients", (0, auth_1.allow)("DOCTOR", "SCHEDULER", "HOSPITAL_ADMIN", "SUPER_ADMIN"), async (req, res, next) => { try {
    const q = pageSchema.parse(req.query), u = req.user;
    let where = {};
    if (u.role === "DOCTOR")
        where.assignedDoctorId = u.id;
    if (u.role !== "SUPER_ADMIN")
        where.hospitalId = u.hospitalId;
    if (q.department)
        where.department = q.department;
    if (q.riskBand && u.role !== "SUPER_ADMIN")
        where.riskBand = q.riskBand;
    if (q.status)
        where.status = q.status;
    if (q.search && ["DOCTOR", "SCHEDULER"].includes(u.role))
        where.OR = [{ name: { contains: q.search } }, { patientCode: { contains: q.search } }, { healthIssue: { contains: q.search } }];
    if (u.role === "SUPER_ADMIN" || u.role === "HOSPITAL_ADMIN") {
        const groups = await prisma_1.prisma.patient.groupBy({ by: ["riskBand"], where, _count: { _all: true } });
        return res.json({ data: groups.map(g => ({ riskBand: g.riskBand, count: g._count._all })), total: groups.reduce((a, g) => a + g._count._all, 0), page: q.page, limit: q.limit });
    }
    const [rows, total] = await Promise.all([prisma_1.prisma.patient.findMany({ where, include: includes, skip: (q.page - 1) * q.limit, take: q.limit, orderBy: u.role === "DOCTOR" ? { riskScore: "desc" } : { updatedAt: "desc" } }), prisma_1.prisma.patient.count({ where })]);
    res.json({ data: rows.map(p => (0, sanitize_1.sanitisePatient)(p, u)), total, page: q.page, limit: q.limit });
}
catch (e) {
    next(e);
} });
app.get("/api/patients/:id", (0, auth_1.allow)("DOCTOR", "SCHEDULER"), async (req, res, next) => { try {
    const p = await prisma_1.prisma.patient.findUnique({ where: { id: String(req.params.id) }, include: includes });
    if (!p)
        return res.status(404).json({ error: "Patient not found", code: "NOT_FOUND" });
    res.json((0, sanitize_1.sanitisePatient)(p, req.user));
}
catch (e) {
    next(e);
} });
app.get("/api/patient/me", (0, auth_1.allow)("PATIENT"), async (req, res, next) => { try {
    const id = req.user.patientRecordId;
    if (!id)
        return res.status(404).json({ error: "Patient record not found", code: "NOT_FOUND" });
    const p = await prisma_1.prisma.patient.findUnique({ where: { id }, include: { ...includes, aiReport: true } });
    if (!p)
        return res.status(404).json({ error: "Patient record not found", code: "NOT_FOUND" });
    res.json((0, sanitize_1.sanitisePatient)(p, req.user));
}
catch (e) {
    next(e);
} });
app.get("/api/scheduler/followup", (0, auth_1.allow)("SCHEDULER"), async (req, res, next) => { try {
    const q = pageSchema.parse(req.query), where = { hospitalId: req.user.hospitalId, status: { in: ["Approved", "Modified"] } };
    if (q.department)
        where.department = q.department;
    if (q.riskBand)
        where.riskBand = q.riskBand;
    if (q.search)
        where.OR = [{ name: { contains: q.search } }, { patientCode: { contains: q.search } }];
    const [rows, total] = await Promise.all([prisma_1.prisma.patient.findMany({ where, include: includes, skip: (q.page - 1) * q.limit, take: q.limit, orderBy: [{ followupDueDate: "asc" }, { riskScore: "desc" }] }), prisma_1.prisma.patient.count({ where })]);
    res.json({ data: rows.map(p => (0, sanitize_1.sanitisePatient)(p, req.user)), total, page: q.page, limit: q.limit });
}
catch (e) {
    next(e);
} });
app.get("/api/doctor/worklist", (0, auth_1.allow)("DOCTOR"), async (req, res, next) => { try {
    const q = pageSchema.parse(req.query), where = { assignedDoctorId: req.user.id };
    if (q.status)
        where.status = q.status;
    if (q.riskBand)
        where.riskBand = q.riskBand;
    if (q.department)
        where.department = q.department;
    if (q.search)
        where.OR = [{ name: { contains: q.search } }, { patientCode: { contains: q.search } }];
    const [rows, total] = await Promise.all([prisma_1.prisma.patient.findMany({ where, include: includes, orderBy: { riskScore: "desc" }, skip: (q.page - 1) * q.limit, take: q.limit }), prisma_1.prisma.patient.count({ where })]);
    res.json({ data: rows.map(p => (0, sanitize_1.sanitisePatient)(p, req.user)), total, page: q.page, limit: q.limit });
}
catch (e) {
    next(e);
} });
app.post("/api/scheduler/intake", (0, auth_1.allow)("SCHEDULER"), async (req, res, next) => { try {
    const schema = zod_1.z.object({ name: zod_1.z.string().min(2), age: zod_1.z.number().int().min(1).max(120), gender: zod_1.z.string(), phone: zod_1.z.string().regex(/^\+91-9\d{9}$/), language: zod_1.z.string(), department: zod_1.z.string(), healthIssue: zod_1.z.string().min(5), primaryDiagnosis: zod_1.z.string().min(2), admissionDate: zod_1.z.string(), lengthOfStay: zod_1.z.number().int().min(1), priorAdmissions: zod_1.z.number().int().min(0), emergencyVisits12m: zod_1.z.number().int().min(0), numMedications: zod_1.z.number().int().min(0), numDiagnoses: zod_1.z.number().int().min(1), a1cResult: zod_1.z.string(), dischargeDisposition: zod_1.z.string(), assignedDoctorId: zod_1.z.string(), appointmentDate: zod_1.z.string(), appointmentTime: zod_1.z.string(), appointmentType: zod_1.z.string() });
    const b = schema.parse(req.body);
    const doctor = await prisma_1.prisma.user.findFirst({ where: { id: b.assignedDoctorId, role: "DOCTOR", hospitalId: req.user.hospitalId, department: b.department, active: true } });
    if (!doctor)
        return res.status(400).json({ error: "Choose an active doctor in the selected department", code: "INVALID_DOCTOR" });
    const { appointmentDate, appointmentTime, appointmentType, ...patientData } = b;
    const admission = new Date(b.admissionDate), discharge = new Date(admission);
    discharge.setDate(discharge.getDate() + b.lengthOfStay);
    const scores = (0, risk_1.computeRisk)(b);
    const followupDue = new Date(discharge);
    followupDue.setDate(followupDue.getDate() + (scores.riskBand === "High" ? 2 : scores.riskBand === "Medium" ? 3 : 5));
    const patient = await prisma_1.prisma.patient.create({ data: { ...patientData, patientCode: `PT-${Date.now().toString().slice(-4)}`, hospitalId: req.user.hospitalId, assignedDoctorId: doctor.id, registeredById: req.user.id, admissionDate: admission, dischargeDate: discharge, followupDueDate: followupDue, assignedCoordinator: "Care Coordinator", riskScore: scores.riskScore, riskBand: scores.riskBand, topDrivers: JSON.stringify(scores.topDrivers), status: "Pending Review" } });
    const appt = await prisma_1.prisma.appointment.create({ data: { patientId: patient.id, doctorId: doctor.id, hospitalId: req.user.hospitalId, scheduledById: req.user.id, date: new Date(appointmentDate), time: appointmentTime, type: appointmentType } });
    await audit(req.user, "Patient registered and AI analysis requested", patient.id);
    const draft = await (0, gemini_1.analysePatient)(patient);
    await prisma_1.prisma.aIReport.create({ data: { patientId: patient.id, model: draft.model, latencyMs: draft.latencyMs, riskSummary: draft.riskSummary, clinicianReport: draft.clinicianReport, patientReport: draft.patientReport, redFlags: JSON.stringify(draft.redFlags), source: draft.source } });
    await prisma_1.prisma.aILog.create({ data: { patientId: patient.id, hospitalId: patient.hospitalId, model: draft.model, latencyMs: draft.latencyMs, status: draft.source === "GEMINI" ? "SUCCESS" : "FALLBACK", tokensEstimate: 450 } });
    await audit({ role: "AI_MODEL", name: "AI Model" }, "Draft risk analysis generated", patient.id, { source: draft.source });
    res.status(201).json({ patientCode: patient.patientCode, doctorName: doctor.name, status: "AI analysis complete" });
}
catch (e) {
    next(e);
} });
app.post("/api/ai/analyse/:patientId", (0, auth_1.allow)("DOCTOR"), async (req, res, next) => { try {
    const p = await prisma_1.prisma.patient.findUnique({ where: { id: String(req.params.patientId) } });
    if (!p)
        return res.status(404).json({ error: "Patient not found", code: "NOT_FOUND" });
    if (p.assignedDoctorId !== req.user.id)
        return res.status(403).json({ error: "Access restricted", allowedRole: "DOCTOR", code: "FORBIDDEN" });
    const d = await (0, gemini_1.analysePatient)(p);
    const report = await prisma_1.prisma.aIReport.upsert({ where: { patientId: p.id }, create: { patientId: p.id, model: d.model, latencyMs: d.latencyMs, riskSummary: d.riskSummary, clinicianReport: d.clinicianReport, patientReport: d.patientReport, redFlags: JSON.stringify(d.redFlags), source: d.source }, update: { model: d.model, latencyMs: d.latencyMs, riskSummary: d.riskSummary, clinicianReport: d.clinicianReport, patientReport: d.patientReport, redFlags: JSON.stringify(d.redFlags), source: d.source, doctorApproved: false, approvedAt: null, approvedById: null } });
    await prisma_1.prisma.aILog.create({ data: { patientId: p.id, hospitalId: p.hospitalId, model: d.model, latencyMs: d.latencyMs, status: d.source === "GEMINI" ? "SUCCESS" : "FALLBACK", tokensEstimate: 450 } });
    await prisma_1.prisma.patient.update({ where: { id: p.id }, data: { status: "Pending Review", decisionTimestamp: null, rejectionReason: null } });
    await audit(req.user, "AI analysis drafted", p.id, { source: d.source });
    res.json({ id: report.id, riskSummary: report.riskSummary, clinicianReport: report.clinicianReport, patientReport: report.patientReport, redFlags: JSON.parse(report.redFlags), source: report.source });
}
catch (e) {
    next(e);
} });
app.patch("/api/doctor/patients/:id/decision", (0, auth_1.allow)("DOCTOR"), async (req, res, next) => { try {
    const b = zod_1.z.object({ decision: zod_1.z.enum(["Approved", "Modified", "Rejected"]), notes: zod_1.z.string().optional(), rejectionReason: zod_1.z.enum(["Patient has adequate home support", "Risk factors are planned/elective", "Already enrolled in another programme", "Clinically disagree with risk assessment", "Other"]).optional(), patientReportEdited: zod_1.z.string().optional(), approvedInterventionIds: zod_1.z.array(zod_1.z.string()).default([]) }).parse(req.body);
    const p = await prisma_1.prisma.patient.findUnique({ where: { id: String(req.params.id) }, include: { aiReport: true } });
    if (!p)
        return res.status(404).json({ error: "Patient not found", code: "NOT_FOUND" });
    if (p.assignedDoctorId !== req.user.id)
        return res.status(403).json({ error: "Access restricted", allowedRole: "DOCTOR", code: "FORBIDDEN" });
    if (b.decision !== "Rejected" && !p.aiReport)
        return res.status(409).json({ error: "Generate an AI report draft before signing the care plan", code: "REPORT_NOT_FOUND" });
    if (b.decision === "Modified" && !b.notes?.trim())
        return res.status(400).json({ error: "Add clinician notes before modifying this plan", code: "VALIDATION_ERROR" });
    if (b.decision === "Rejected" && !b.rejectionReason)
        return res.status(400).json({ error: "Choose a rejection reason", code: "VALIDATION_ERROR" });
    if (b.decision !== "Rejected" && b.approvedInterventionIds.length === 0)
        return res.status(400).json({ error: "Approve at least one intervention before signing the plan", code: "VALIDATION_ERROR" });
    const now = new Date();
    await prisma_1.prisma.$transaction(async (tx) => { await tx.intervention.updateMany({ where: { patientId: p.id }, data: { approved: false } }); if (b.approvedInterventionIds.length)
        await tx.intervention.updateMany({ where: { patientId: p.id, id: { in: b.approvedInterventionIds } }, data: { approved: true } }); await tx.patient.update({ where: { id: p.id }, data: { status: b.decision, clinicianName: req.user.name, clinicianNotes: b.notes || "", decisionTimestamp: now, rejectionReason: b.rejectionReason || null } }); if (p.aiReport && b.decision !== "Rejected")
        await tx.aIReport.update({ where: { patientId: p.id }, data: { doctorApproved: true, approvedById: req.user.id, approvedAt: now, patientReportEdited: b.patientReportEdited } }); if (p.aiReport && b.decision === "Rejected")
        await tx.aIReport.update({ where: { patientId: p.id }, data: { doctorApproved: false, approvedAt: null, approvedById: null } }); await tx.auditEvent.create({ data: { patientId: p.id, actorId: req.user.id, actorName: req.user.name, actorRole: req.user.role, action: `Care plan ${b.decision.toLowerCase()}`, metadata: JSON.stringify({ notes: b.notes, rejectionReason: b.rejectionReason }) } }); });
    res.json({ status: b.decision, decisionTimestamp: now });
}
catch (e) {
    next(e);
} });
app.post("/api/doctor/patients/:id/reopen", (0, auth_1.allow)("DOCTOR"), async (req, res, next) => { try {
    const p = await prisma_1.prisma.patient.findUnique({ where: { id: String(req.params.id), assignedDoctorId: req.user.id }, include: { aiReport: true } });
    if (!p)
        return res.status(404).json({ error: "Patient not found", code: "NOT_FOUND" });
    await prisma_1.prisma.$transaction(async (tx) => { await tx.patient.update({ where: { id: p.id }, data: { status: "Pending Review", decisionTimestamp: null, rejectionReason: null } }); if (p.aiReport)
        await tx.aIReport.update({ where: { patientId: p.id }, data: { doctorApproved: false, approvedAt: null, approvedById: null } }); await tx.auditEvent.create({ data: { patientId: p.id, actorId: req.user.id, actorName: req.user.name, actorRole: req.user.role, action: "Care plan review reopened" } }); });
    res.json({ status: "Pending Review" });
}
catch (e) {
    next(e);
} });
app.patch("/api/medications/:id", (0, auth_1.allow)("DOCTOR"), async (req, res, next) => { try {
    const b = zod_1.z.object({ status: zod_1.z.enum(["Approved", "Rejected"]), doctorNote: zod_1.z.string().optional() }).parse(req.body);
    const m = await prisma_1.prisma.medication.findUnique({ where: { id: String(req.params.id) }, include: { patient: { select: { assignedDoctorId: true, id: true } } } });
    if (!m || m.patient.assignedDoctorId !== req.user.id)
        return res.status(403).json({ error: "Access restricted", allowedRole: "DOCTOR" });
    const result = await prisma_1.prisma.medication.update({ where: { id: m.id }, data: { status: b.status, doctorNote: b.doctorNote || "" } });
    await audit(req.user, `Medication ${b.status.toLowerCase()}`, m.patient.id, { medicationId: m.id });
    res.json({ id: result.id, status: result.status });
}
catch (e) {
    next(e);
} });
app.post("/api/doctor/patients/:id/medications", (0, auth_1.allow)("DOCTOR"), async (req, res, next) => { try {
    const b = zod_1.z.object({ name: zod_1.z.string().min(1), dosage: zod_1.z.string().min(1), frequency: zod_1.z.string().min(1), duration: zod_1.z.string().min(1), rationale: zod_1.z.string().optional() }).parse(req.body);
    const p = await prisma_1.prisma.patient.findUnique({ where: { id: String(req.params.id), assignedDoctorId: req.user.id } });
    if (!p)
        return res.status(404).json({ error: "Patient not found", code: "NOT_FOUND" });
    const med = await prisma_1.prisma.medication.create({ data: { ...b, patientId: p.id, rationale: b.rationale || "Added by treating doctor", source: "Doctor Added", status: "Approved" } });
    await audit(req.user, "Doctor-added medication created", p.id, { medicationId: med.id });
    res.status(201).json({ id: med.id, status: med.status });
}
catch (e) {
    next(e);
} });
app.patch("/api/doctor/patients/:id/report", (0, auth_1.allow)("DOCTOR"), async (req, res, next) => { try {
    const { patientReport } = zod_1.z.object({ patientReport: zod_1.z.string().min(1).max(10000) }).parse(req.body);
    const p = await prisma_1.prisma.patient.findUnique({ where: { id: String(req.params.id), assignedDoctorId: req.user.id }, select: { id: true, aiReport: { select: { id: true } } } });
    if (!p)
        return res.status(404).json({ error: "Patient not found", code: "NOT_FOUND" });
    if (!p.aiReport)
        return res.status(409).json({ error: "Generate an AI report draft first", code: "REPORT_NOT_FOUND" });
    const report = await prisma_1.prisma.$transaction(async (tx) => { const r = await tx.aIReport.update({ where: { patientId: p.id }, data: { patientReportEdited: patientReport, doctorApproved: false, approvedAt: null, approvedById: null } }); await tx.patient.update({ where: { id: p.id }, data: { status: "Pending Review", decisionTimestamp: null } }); await tx.auditEvent.create({ data: { patientId: p.id, actorId: req.user.id, actorName: req.user.name, actorRole: req.user.role, action: "Patient-facing draft edited; sign-off reset" } }); return r; });
    res.json({ saved: true, reportId: report.id });
}
catch (e) {
    next(e);
} });
app.get("/api/patients/:id/audit", async (req, res, next) => { try {
    const p = await prisma_1.prisma.patient.findUnique({ where: { id: String(req.params.id) }, select: { id: true, assignedDoctorId: true, hospitalId: true } });
    if (!p)
        return res.status(404).json({ error: "Patient not found", code: "NOT_FOUND" });
    const u = req.user;
    if (u.role === "DOCTOR" && p.assignedDoctorId !== u.id)
        return res.status(403).json({ error: "Access restricted", allowedRole: "DOCTOR" });
    if (u.role === "PATIENT" || u.role === "SUPER_ADMIN" || u.hospitalId !== p.hospitalId)
        return res.status(403).json({ error: "Access restricted", allowedRole: u.role === "SCHEDULER" ? "SCHEDULER" : "HOSPITAL_ADMIN" });
    const q = pageSchema.parse(req.query);
    const [events, total] = await Promise.all([prisma_1.prisma.auditEvent.findMany({ where: { patientId: p.id }, orderBy: { ts: "asc" }, skip: (q.page - 1) * q.limit, take: q.limit }), prisma_1.prisma.auditEvent.count({ where: { patientId: p.id } })]);
    const data = events.map(({ metadata, ...event }) => ({ ...event, metadata: u.role === "DOCTOR" ? metadata : null }));
    res.json({ data, total, page: q.page, limit: q.limit });
}
catch (e) {
    next(e);
} });
app.get("/api/doctors", (0, auth_1.allow)("SCHEDULER", "HOSPITAL_ADMIN"), async (req, res, next) => { try {
    const q = pageSchema.parse(req.query), where = { role: "DOCTOR", hospitalId: req.user.hospitalId, active: true };
    if (q.department)
        where.department = q.department;
    if (q.search)
        where.name = { contains: q.search };
    const [data, total] = await Promise.all([prisma_1.prisma.user.findMany({ where, select: { id: true, name: true, department: true, specialisation: true, _count: { select: { doctorPatients: true } } }, orderBy: { name: "asc" }, skip: (q.page - 1) * q.limit, take: q.limit }), prisma_1.prisma.user.count({ where })]);
    res.json({ data, total, page: q.page, limit: q.limit });
}
catch (e) {
    next(e);
} });
app.get("/api/hospital/dashboard", (0, auth_1.allow)("HOSPITAL_ADMIN"), async (req, res, next) => { try {
    const w = { hospitalId: req.user.hospitalId };
    const [ps, facility] = await Promise.all([prisma_1.prisma.patient.findMany({ where: w, select: { riskScore: true, riskBand: true, status: true, followupStatus: true, department: true, topDrivers: true } }), prisma_1.prisma.hospital.findUnique({ where: { id: req.user.hospitalId }, select: { totalBeds: true, occupiedBeds: true } })]);
    const high = ps.filter(p => p.riskBand === "High").length;
    const departments = [...new Set(ps.map(p => p.department))];
    const departmentRiskScores = departments.map(department => { const rows = ps.filter(p => p.department === department); return { department, averageRiskScore: Math.round(rows.reduce((n, p) => n + p.riskScore, 0) / Math.max(1, rows.length)), patients: rows.length, approved: rows.filter(p => p.status === "Approved").length, modified: rows.filter(p => p.status === "Modified").length, rejected: rows.filter(p => p.status === "Rejected").length, pending: rows.filter(p => p.status === "Pending Review").length }; });
    const riskBandCounts = ["High", "Medium", "Low"].map(riskBand => ({ riskBand, count: ps.filter(p => p.riskBand === riskBand).length }));
    const driverCounts = new Map();
    for (const patient of ps)
        for (const driver of JSON.parse(patient.topDrivers || "[]")) {
            const item = driverCounts.get(driver.feature) || { driver: driver.feature, count: 0 };
            item.count++;
            driverCounts.set(driver.feature, item);
        }
    res.json({ patientsTracked: ps.length, highRiskCount: high, highRiskShare: ps.length ? Math.round(high / ps.length * 100) : 0, plansApproved: ps.filter(p => ["Approved", "Modified"].includes(p.status)).length, followupCompletion: ps.length ? Math.round(ps.filter(p => p.followupStatus === "Completed").length / ps.length * 100) : 0, estimatedBedDaysSaved: Math.round(high * .20 * 4.5), departmentRiskScores, riskBandCounts, driverCounts: [...driverCounts.values()].sort((a, b) => b.count - a.count).slice(0, 5), capacity: facility, model: { name: "LightGBM", auc: modelCard_1.MODEL_AUC, recall: modelCard_1.MODEL_RECALL, baseline: "LACE Index", baselineAuc: modelCard_1.BASELINE_AUC, baselineRecall: modelCard_1.BASELINE_RECALL } });
}
catch (e) {
    next(e);
} });
app.patch("/api/followup/:id/status", (0, auth_1.allow)("SCHEDULER"), async (req, res, next) => { try {
    const { status } = zod_1.z.object({ status: zod_1.z.enum(["Not Started", "Contacted", "Completed"]) }).parse(req.body);
    const p = await prisma_1.prisma.patient.findUnique({ where: { id: String(req.params.id) } });
    if (!p || p.hospitalId !== req.user.hospitalId)
        return res.status(404).json({ error: "Patient not found", code: "NOT_FOUND" });
    if (!["Approved", "Modified"].includes(p.status))
        return res.status(403).json({ error: "Doctor approval is required before follow-up", allowedRole: "DOCTOR" });
    await prisma_1.prisma.patient.update({ where: { id: p.id }, data: { followupStatus: status } });
    await audit(req.user, `Follow-up status changed to ${status}`, p.id);
    res.json({ status });
}
catch (e) {
    next(e);
} });
app.post("/api/scheduler/patients/:id/action", (0, auth_1.allow)("SCHEDULER"), async (req, res, next) => { try {
    const b = zod_1.z.object({ action: zod_1.z.enum(["Call patient", "Send reminder", "Log contact"]), method: zod_1.z.enum(["Phone", "SMS", "Home visit", "Video"]).optional(), outcomeNotes: zod_1.z.string().max(1000).optional() }).parse(req.body);
    const p = await prisma_1.prisma.patient.findUnique({ where: { id: String(req.params.id) }, select: { id: true, hospitalId: true, status: true } });
    if (!p || p.hospitalId !== req.user.hospitalId)
        return res.status(404).json({ error: "Patient not found", code: "NOT_FOUND" });
    if (b.action === "Send reminder" && !(["Approved", "Modified"].includes(p.status)))
        return res.status(403).json({ error: "Doctor approval is required before sending reminders", allowedRole: "DOCTOR" });
    await audit(req.user, b.action, p.id, { method: b.method, simulated: b.action === "Send reminder", outcomeNotes: b.outcomeNotes });
    res.json({ logged: true, simulated: b.action === "Send reminder" });
}
catch (e) {
    next(e);
} });
app.patch("/api/scheduler/appointments/:id/reschedule", (0, auth_1.allow)("SCHEDULER"), async (req, res, next) => { try {
    const b = zod_1.z.object({ date: zod_1.z.string(), time: zod_1.z.string() }).parse(req.body);
    const a = await prisma_1.prisma.appointment.findUnique({ where: { id: String(req.params.id) } });
    if (!a || a.hospitalId !== req.user.hospitalId)
        return res.status(404).json({ error: "Appointment not found", code: "NOT_FOUND" });
    const result = await prisma_1.prisma.appointment.update({ where: { id: a.id }, data: { date: new Date(b.date), time: b.time, status: "Rescheduled" } });
    await audit(req.user, "Appointment rescheduled", a.patientId, { date: b.date, time: b.time });
    res.json({ id: result.id, status: result.status, date: result.date, time: result.time });
}
catch (e) {
    next(e);
} });
app.post("/api/doctor/patients/:id/interventions", (0, auth_1.allow)("DOCTOR"), async (req, res, next) => { try {
    const b = zod_1.z.object({ action: zod_1.z.string().min(3).max(240), owner: zod_1.z.string().min(2).default("Care Team"), priority: zod_1.z.enum(["High", "Medium", "Low"]).default("Medium"), linkedDriver: zod_1.z.string().default("Clinician added") }).parse(req.body);
    const p = await prisma_1.prisma.patient.findUnique({ where: { id: String(req.params.id), assignedDoctorId: req.user.id }, select: { id: true } });
    if (!p)
        return res.status(404).json({ error: "Patient not found", code: "NOT_FOUND" });
    const item = await prisma_1.prisma.intervention.create({ data: { ...b, patientId: p.id, approved: false } });
    await audit(req.user, "Custom intervention added", p.id, { interventionId: item.id });
    res.status(201).json({ id: item.id, action: item.action, approved: false });
}
catch (e) {
    next(e);
} });
app.get("/api/hospital/staff", (0, auth_1.allow)("HOSPITAL_ADMIN", "SUPER_ADMIN"), async (req, res, next) => { try {
    const q = pageSchema.parse(req.query);
    const where = { role: { in: ["HOSPITAL_ADMIN", "SCHEDULER", "DOCTOR"] } };
    if (req.user.role !== "SUPER_ADMIN")
        where.hospitalId = req.user.hospitalId;
    if (q.search)
        where.OR = [{ name: { contains: q.search } }, { email: { contains: q.search } }];
    const [data, total] = await Promise.all([prisma_1.prisma.user.findMany({ where, select: { id: true, name: true, email: true, role: true, hospitalId: true, department: true, active: true, hospital: { select: { name: true } }, _count: { select: { doctorPatients: true } } }, skip: (q.page - 1) * q.limit, take: q.limit }), prisma_1.prisma.user.count({ where })]);
    res.json({ data, total, page: q.page, limit: q.limit });
}
catch (e) {
    next(e);
} });
app.post("/api/admin/hospitals", (0, auth_1.allow)("SUPER_ADMIN"), async (req, res, next) => { try {
    const b = zod_1.z.object({ name: zod_1.z.string().min(3), city: zod_1.z.string().min(2), state: zod_1.z.string().min(2), totalBeds: zod_1.z.number().int().positive(), occupiedBeds: zod_1.z.number().int().min(0), departments: zod_1.z.array(zod_1.z.string().min(2)).min(1) }).parse(req.body);
    if (b.occupiedBeds > b.totalBeds)
        return res.status(400).json({ error: "Occupied beds cannot exceed total beds", code: "VALIDATION_ERROR" });
    const hospital = await prisma_1.prisma.hospital.create({ data: { ...b, departments: JSON.stringify(b.departments), onboardedDate: new Date(), status: "Active" } });
    await audit(req.user, "Hospital created", undefined, { hospitalId: hospital.id });
    res.status(201).json({ id: hospital.id, name: hospital.name, status: hospital.status });
}
catch (e) {
    next(e);
} });
app.patch("/api/admin/hospitals/:id/status", (0, auth_1.allow)("SUPER_ADMIN"), async (req, res, next) => { try {
    const { status } = zod_1.z.object({ status: zod_1.z.enum(["Active", "Suspended"]) }).parse(req.body);
    const hospital = await prisma_1.prisma.hospital.update({ where: { id: String(req.params.id) }, data: { status } });
    await audit(req.user, `Hospital ${status.toLowerCase()}`, undefined, { hospitalId: hospital.id });
    res.json({ id: hospital.id, status: hospital.status });
}
catch (e) {
    next(e);
} });
app.post("/api/admin/staff", (0, auth_1.allow)("SUPER_ADMIN"), async (req, res, next) => { try {
    const b = zod_1.z.object({ name: zod_1.z.string().min(2), email: zod_1.z.string().email(), password: zod_1.z.string().min(8), role: zod_1.z.enum(["HOSPITAL_ADMIN", "SCHEDULER", "DOCTOR"]), hospitalId: zod_1.z.string().optional(), department: zod_1.z.string().optional(), specialisation: zod_1.z.string().optional() }).parse(req.body);
    if (!b.hospitalId)
        return res.status(400).json({ error: "Choose a hospital for this staff account", code: "VALIDATION_ERROR" });
    if (b.hospitalId && !await prisma_1.prisma.hospital.findUnique({ where: { id: b.hospitalId } }))
        return res.status(400).json({ error: "Hospital not found", code: "INVALID_HOSPITAL" });
    const staff = await prisma_1.prisma.user.create({ data: { name: b.name, email: b.email, passwordHash: await bcryptjs_1.default.hash(b.password, 10), role: b.role, hospitalId: b.hospitalId || null, department: b.department || null, specialisation: b.specialisation || null } });
    await audit(req.user, "Staff account created", undefined, { staffId: staff.id, role: staff.role, hospitalId: staff.hospitalId });
    res.status(201).json({ id: staff.id, name: staff.name, email: staff.email, role: staff.role });
}
catch (e) {
    next(e);
} });
app.post("/api/hospital/staff", (0, auth_1.allow)("HOSPITAL_ADMIN"), async (req, res, next) => { try {
    const b = zod_1.z.object({ name: zod_1.z.string().min(2), email: zod_1.z.string().email(), password: zod_1.z.string().min(8), role: zod_1.z.enum(["SCHEDULER", "DOCTOR"]), department: zod_1.z.string().optional(), specialisation: zod_1.z.string().optional() }).parse(req.body);
    const staff = await prisma_1.prisma.user.create({ data: { name: b.name, email: b.email, passwordHash: await bcryptjs_1.default.hash(b.password, 10), role: b.role, hospitalId: req.user.hospitalId, department: b.department || null, specialisation: b.specialisation || null } });
    await audit(req.user, "Hospital staff account created", undefined, { staffId: staff.id, role: staff.role });
    res.status(201).json({ id: staff.id, name: staff.name, email: staff.email, role: staff.role });
}
catch (e) {
    next(e);
} });
app.patch("/api/staff/:id/active", (0, auth_1.allow)("SUPER_ADMIN", "HOSPITAL_ADMIN"), async (req, res, next) => { try {
    const { active } = zod_1.z.object({ active: zod_1.z.boolean() }).parse(req.body);
    const target = await prisma_1.prisma.user.findUnique({ where: { id: String(req.params.id) } });
    if (!target || (req.user.role === "HOSPITAL_ADMIN" && target.hospitalId !== req.user.hospitalId))
        return res.status(404).json({ error: "Staff member not found", code: "NOT_FOUND" });
    const staff = await prisma_1.prisma.user.update({ where: { id: target.id }, data: { active } });
    await audit(req.user, `Staff account ${active ? "activated" : "deactivated"}`, undefined, { staffId: staff.id });
    res.json({ id: staff.id, active: staff.active });
}
catch (e) {
    next(e);
} });
app.get("/api/admin/hospitals", (0, auth_1.allow)("SUPER_ADMIN"), async (req, res, next) => { try {
    const q = pageSchema.parse(req.query), where = {};
    if (q.search)
        where.OR = [{ name: { contains: q.search } }, { city: { contains: q.search } }, { state: { contains: q.search } }];
    const [data, total] = await Promise.all([prisma_1.prisma.hospital.findMany({ where, include: { _count: { select: { users: true, patients: true } } }, skip: (q.page - 1) * q.limit, take: q.limit, orderBy: { name: "asc" } }), prisma_1.prisma.hospital.count({ where })]);
    res.json({ data, total, page: q.page, limit: q.limit });
}
catch (e) {
    next(e);
} });
app.get("/api/admin/ai-logs", (0, auth_1.allow)("SUPER_ADMIN"), async (req, res, next) => { try {
    const q = pageSchema.parse(req.query);
    const [rows, total] = await Promise.all([prisma_1.prisma.aILog.findMany({ orderBy: { ts: "desc" }, skip: (q.page - 1) * q.limit, take: q.limit }), prisma_1.prisma.aILog.count()]);
    res.json({ data: rows.map(({ id, patientId, hospitalId, ...rest }) => ({ ...rest, hospital: hospitalId, content: "Redacted" })), total, page: q.page, limit: q.limit });
}
catch (e) {
    next(e);
} });
app.post("/api/appointments/:id/decision", (0, auth_1.allow)("DOCTOR"), async (req, res, next) => { try {
    const b = zod_1.z.object({ status: zod_1.z.enum(["Approved", "Rejected", "Rescheduled"]), doctorRemarks: zod_1.z.string().optional(), date: zod_1.z.string().optional(), time: zod_1.z.string().optional() }).parse(req.body);
    const ap = await prisma_1.prisma.appointment.findUnique({ where: { id: String(req.params.id) } });
    if (!ap || ap.doctorId !== req.user.id)
        return res.status(403).json({ error: "Access restricted", allowedRole: "DOCTOR" });
    const result = await prisma_1.prisma.appointment.update({ where: { id: ap.id }, data: { status: b.status, doctorRemarks: b.doctorRemarks || "", ...(b.date ? { date: new Date(b.date) } : {}), ...(b.time ? { time: b.time } : {}) } });
    await audit(req.user, `Appointment ${b.status.toLowerCase()}`, ap.patientId);
    res.json(result);
}
catch (e) {
    next(e);
} });
app.get("/api/doctor/patients/:id/discharge", (0, auth_1.allow)("DOCTOR"), async (req, res, next) => { try {
    const p = await prisma_1.prisma.patient.findUnique({ where: { id: String(req.params.id) }, include: { medications: true, interventions: true, hospital: true, assignedDoctor: true } });
    if (!p || p.assignedDoctorId !== req.user.id)
        return res.status(403).json({ error: "Access restricted", allowedRole: "DOCTOR" });
    res.json({ patient: { id: p.id, name: p.name, patientCode: p.patientCode, age: p.age, department: p.department, primaryDiagnosis: p.primaryDiagnosis, lengthOfStay: p.lengthOfStay, dischargeDate: p.dischargeDate, followupDueDate: p.followupDueDate, assignedCoordinator: p.assignedCoordinator, status: p.status, clinicianName: p.clinicianName, decisionTimestamp: p.decisionTimestamp }, hospital: p.hospital.name, medications: p.medications.filter(m => m.status === "Approved"), interventions: p.interventions.filter(i => i.approved), approved: p.status === "Approved" || p.status === "Modified" });
}
catch (e) {
    next(e);
} });
app.use((_req, res) => res.status(404).json({ error: "Route not found", code: "NOT_FOUND" }));
app.use((err, _req, res, _next) => { if (err?.name === "ZodError")
    return res.status(400).json({ error: "Request validation failed", code: "VALIDATION_ERROR", details: err.issues?.map((i) => ({ path: i.path, message: i.message })) }); const status = err.status || 500; res.status(status).json({ error: status === 403 ? "Access restricted" : "Request could not be completed", ...(err.allowedRole ? { allowedRole: err.allowedRole } : {}), code: status === 403 ? "FORBIDDEN" : "INTERNAL_ERROR" }); });
app.listen(Number(process.env.PORT) || 4000, () => console.log(`ReAdmit Guard API listening on ${Number(process.env.PORT) || 4000}`));
