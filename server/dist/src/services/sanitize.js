"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sanitisePatient = sanitisePatient;
const staffDoctor = (u) => u.role === "DOCTOR";
function sanitisePatient(p, u) {
    const ownDoctor = staffDoctor(u) && p.assignedDoctorId === u.id;
    const ownPatient = u.role === "PATIENT" && p.id === u.patientRecordId;
    const ownHospital = u.hospitalId === p.hospitalId;
    if (u.role === "DOCTOR" && !ownDoctor)
        throw Object.assign(new Error("Access restricted"), { status: 403, allowedRole: "DOCTOR" });
    if (u.role === "SCHEDULER" && !ownHospital)
        throw Object.assign(new Error("Access restricted"), { status: 403, allowedRole: "SCHEDULER" });
    if (u.role === "PATIENT" && !ownPatient)
        throw Object.assign(new Error("Access restricted"), { status: 403, allowedRole: "PATIENT" });
    if (u.role === "SUPER_ADMIN" || u.role === "HOSPITAL_ADMIN")
        throw Object.assign(new Error("Aggregate data only"), { status: 403, allowedRole: "DOCTOR" });
    const base = { id: p.id, patientCode: p.patientCode, name: p.name, age: p.age, gender: p.gender, department: p.department, healthIssue: p.healthIssue, language: p.language, status: p.status, followupStatus: p.followupStatus, followupDueDate: p.followupDueDate, assignedCoordinator: p.assignedCoordinator, assignedDoctor: p.assignedDoctor ? { id: p.assignedDoctor.id, name: p.assignedDoctor.name, specialisation: p.assignedDoctor.specialisation } : undefined, hospital: p.hospital ? { id: p.hospital.id, name: p.hospital.name, city: p.hospital.city } : undefined, appointment: p.appointments?.[0] ? { date: p.appointments[0].date, time: p.appointments[0].time, type: p.appointments[0].type, status: p.appointments[0].status, doctorRemarks: p.appointments[0].doctorRemarks } : undefined };
    if (ownPatient)
        return { id: p.id, patientCode: p.patientCode, name: p.name, age: p.age, gender: p.gender, department: p.department, healthIssue: p.healthIssue, language: p.language, followupDueDate: p.followupDueDate, assignedCoordinator: p.assignedCoordinator, assignedDoctor: p.assignedDoctor ? { name: p.assignedDoctor.name, specialisation: p.assignedDoctor.specialisation } : undefined, hospital: p.hospital ? { name: p.hospital.name, city: p.hospital.city } : undefined, appointment: p.appointments?.[0] ? { date: p.appointments[0].date, time: p.appointments[0].time, type: p.appointments[0].type, status: p.appointments[0].status } : undefined, aiReport: p.aiReport?.doctorApproved ? { patientReport: p.aiReport.patientReportEdited || p.aiReport.patientReport, doctorApproved: true, approvedAt: p.aiReport.approvedAt, approvedBy: p.clinicianName } : null, reviewingDoctor: p.clinicianName || p.assignedDoctor?.name, medications: (p.medications || []).filter((m) => m.status === "Approved").map(({ name, dosage, frequency, duration }) => ({ name, dosage, frequency, duration })), interventions: (p.interventions || []).filter((i) => i.approved).map(({ action, owner }) => ({ action, owner })) };
    const shared = { ...base };
    if (staffDoctor(u))
        Object.assign(shared, { primaryDiagnosis: p.primaryDiagnosis, phone: p.phone, admissionDate: p.admissionDate, dischargeDate: p.dischargeDate, lengthOfStay: p.lengthOfStay, priorAdmissions: p.priorAdmissions, emergencyVisits12m: p.emergencyVisits12m, numMedications: p.numMedications, numDiagnoses: p.numDiagnoses, a1cResult: p.a1cResult, dischargeDisposition: p.dischargeDisposition, riskScore: p.riskScore, riskBand: p.riskBand, topDrivers: JSON.parse(p.topDrivers || "[]"), clinicianName: p.clinicianName, clinicianNotes: p.clinicianNotes, decisionTimestamp: p.decisionTimestamp, rejectionReason: p.rejectionReason, aiReport: p.aiReport, medications: p.medications, interventions: p.interventions, auditEvents: p.auditEvents });
    else if (u.role === "SCHEDULER")
        Object.assign(shared, { riskBand: p.riskBand, appointments: base.appointment ? [base.appointment] : [], interventions: (p.interventions || []).filter((i) => i.approved).map((i) => ({ action: i.action, owner: i.owner, priority: i.priority, approved: true })) });
    return shared;
}
