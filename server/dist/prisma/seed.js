"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
process.env.DATABASE_URL ||= "file:./dev.db";
const client_1 = require("@prisma/client");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const db = new client_1.PrismaClient();
const depts = ["Cardiology", "Endocrinology", "General Medicine", "Nephrology", "Pulmonology"];
const hospitals = [{ id: "H-01", name: "Apollo Community Hospital", city: "Chennai", state: "Tamil Nadu", totalBeds: 420, occupiedBeds: 362 }, { id: "H-02", name: "Sunrise Multispeciality", city: "Hyderabad", state: "Telangana", totalBeds: 280, occupiedBeds: 231 }, { id: "H-03", name: "Lotus General Hospital", city: "Pune", state: "Maharashtra", totalBeds: 350, occupiedBeds: 298 }, { id: "H-04", name: "Meridian Health City", city: "Kochi", state: "Kerala", totalBeds: 190, occupiedBeds: 142 }];
const first = ["Ramesh", "Lakshmi", "Arjun", "Meena", "Vikram", "Anita", "Suresh", "Kavitha", "Rajesh", "Divya", "Mohan", "Pooja", "Karthik", "Asha", "Sanjay", "Nisha", "Deepak", "Geetha", "Ravi", "Shalini", "Manoj", "Priya", "Gopal", "Indira", "Hari", "Rekha", "Ajay", "Suma", "Joseph", "Mary", "Imran", "Farah", "Rohan", "Neha", "Anil", "Leela", "Prakash", "Sunita", "Kiran", "Uma", "Dinesh", "Shweta", "Bala", "Latha", "Ashok", "Radha", "Naveen", "Jaya", "Thomas", "Anjali", "Siva", "Mala"];
const last = ["Iyer", "Nair", "Reddy", "Rao", "Sharma", "Menon", "Kumar", "Pillai", "Patel", "Desai", "Kulkarni", "Das", "Fernandes", "Joseph", "Shetty", "Naidu"];
const patientCopy = { English: "Your care team has made this plan to help you feel better at home. Take each medicine the way your doctor or pharmacist explained. Keep your medicine list with you and bring it to your next visit. Please go to your follow-up appointment, even if you are starting to feel better. Your doctor or care coordinator can answer questions and help you understand the next steps. If you feel worse, have a new problem, or cannot take your medicines, call your care team. If you have a serious or sudden problem, call 1800-555-0199 or get urgent help. Your doctor will review this plan with you before you use it.", Hindi: "आपकी देखभाल की टीम ने घर पर आपकी मदद के लिए यह योजना बनाई है। हर दवा डॉक्टर या फार्मासिस्ट के बताए तरीके से लें। अपनी दवाओं की सूची अगली मुलाकात पर साथ लाएँ। ठीक महसूस होने पर भी तय की गई मुलाकात पर जाएँ। सवाल होने पर अपनी देखभाल की टीम से बात करें। हालत बिगड़े, नई परेशानी हो या दवा लेना कठिन लगे, तो हमें फोन करें। अचानक गंभीर परेशानी हो तो 1800-555-0199 पर कॉल करें या तुरंत मदद लें। इस योजना को अपनाने से पहले आपके डॉक्टर इसकी समीक्षा करेंगे।", Tamil: "வீட்டில் நீங்கள் நலமாக இருக்க உங்கள் பராமரிப்புக் குழு இந்தத் திட்டத்தைத் தயாரித்துள்ளது. மருத்துவர் அல்லது மருந்தாளர் கூறியபடி மருந்துகளை எடுத்துக் கொள்ளுங்கள். உங்கள் மருந்துப் பட்டியலை அடுத்த சந்திப்புக்கு எடுத்துச் செல்லுங்கள். நலம் மேம்பட்டாலும் தொடர்ந்து சந்திப்புக்கு வாருங்கள். கேள்விகள் இருந்தால் உங்கள் பராமரிப்புக் குழுவிடம் பேசுங்கள். உடல்நிலை மோசமானால், புதிய பிரச்சினை ஏற்பட்டால் அல்லது மருந்து எடுக்க முடியாவிட்டால் எங்களை அழையுங்கள். திடீர் அவசர நிலைக்கு 1800-555-0199 என்ற எண்ணை அழைக்கவும் அல்லது உடனடி உதவி பெறவும். இந்தத் திட்டத்தைப் பயன்படுத்துவதற்கு முன் உங்கள் மருத்துவர் இதைச் சரிபார்ப்பார்.", Telugu: "ఇంట్లో మీరు కోలుకోవడానికి మీ సంరక్షణ బృందం ఈ ప్రణాళికను రూపొందించింది. వైద్యుడు లేదా ఫార్మసిస్ట్ చెప్పిన విధంగా మందులు తీసుకోండి. మీ మందుల జాబితాను తదుపరి సందర్శనకు తీసుకురండి. ఆరోగ్యం మెరుగైనా మీ తదుపరి అపాయింట్‌మెంట్‌కు వెళ్లండి. సందేహాలు ఉంటే మీ సంరక్షణ బృందంతో మాట్లాడండి. ఆరోగ్యం మరింత క్షీణించినా, కొత్త సమస్య వచ్చినా లేదా మందులు తీసుకోవడం కష్టమైనా మాకు ఫోన్ చేయండి. అకస్మాత్తుగా తీవ్రమైన సమస్య వస్తే 1800-555-0199కు కాల్ చేయండి లేదా తక్షణ సహాయం పొందండి. ఈ ప్రణాళికను పాటించే ముందు మీ వైద్యుడు దీన్ని సమీక్షిస్తారు." };
async function main() {
    const hash = await bcryptjs_1.default.hash("demo1234", 10);
    for (const h of hospitals)
        await db.hospital.upsert({ where: { id: h.id }, create: { ...h, status: "Active", onboardedDate: new Date("2024-01-15"), departments: JSON.stringify(depts) }, update: { ...h, departments: JSON.stringify(depts) } });
    const user = (id, name, email, role, hospitalId, department, specialisation, patientRecordId) => db.user.upsert({ where: { email }, create: { id, name, email, passwordHash: hash, role, hospitalId, department, specialisation, patientRecordId }, update: { name, passwordHash: hash, role, hospitalId, department, specialisation, patientRecordId, active: true } });
    await user("U-SA", "Arvind Krishnan", "admin@readmitguard.io", "SUPER_ADMIN", null);
    for (let i = 0; i < 4; i++)
        await user(`U-HA-${i}`, `${hospitals[i].name} Admin`, `admin@${["apollo-community.in", "sunrise-health.in", "lotus-general.in", "meridian-health.in"][i]}`, "HOSPITAL_ADMIN", hospitals[i].id);
    const schedulers = [];
    const doctors = [];
    for (let h = 0; h < 4; h++)
        for (let j = 0; j < (h < 2 ? 2 : 1); j++)
            schedulers.push(await user(`U-S-${h}-${j}`, `Scheduler ${h + 1}-${j + 1}`, h === 0 && j === 0 ? "scheduler@apollo-community.in" : `scheduler${h + 1}${j + 1}@demo.in`, "SCHEDULER", hospitals[h].id));
    const docNames = ["Priya Sharma", "Arun Kumar", "Meera Nair", "Vijay Reddy", "Anand Menon", "Sana Patel", "Rohit Rao", "Aditi Das", "Kavita Joshi", "Farhan Khan", "Leena Thomas", "Suresh Pillai"];
    for (let i = 0; i < 12; i++) {
        const h = i < 6 ? 0 : i < 8 ? 1 : i < 10 ? 2 : 3, dep = depts[i % 5], email = i === 0 ? "dr.priya@apollo-community.in" : `dr.${docNames[i].split(" ")[0].toLowerCase()}${i}@${["apollo-community.in", "sunrise-health.in", "lotus-general.in", "meridian-health.in"][h]}`;
        doctors.push(await user(`U-D-${i}`, `Dr. ${docNames[i]}`, email, "DOCTOR", hospitals[h].id, dep, dep));
    }
    const pts = [];
    for (let i = 0; i < 52; i++) {
        const h = i < 30 ? 0 : i < 39 ? 1 : i < 47 ? 2 : 3;
        const band = i < 16 ? "High" : i < 35 ? "Medium" : "Low";
        const prior = band === "High" ? 3 + i % 4 : band === "Medium" ? 1 + i % 3 : i % 2, meds = band === "High" ? 12 + i % 9 : band === "Medium" ? 7 + i % 6 : 3 + i % 5, stay = band === "High" ? 5 + i % 7 : band === "Medium" ? 3 + i % 4 : 1 + i % 3, diagnoses = band === "High" ? 7 + i % 6 : band === "Medium" ? 5 + i % 4 : 3 + i % 3, ed = band === "High" ? 2 + i % 4 : band === "Medium" ? 1 + i % 2 : i % 2;
        const age = 34 + (i * 7) % 55, department = depts[i % 5], a1cResult = i % 3 === 0 ? "High" : "Normal", disposition = i % 8 === 0 ? "Skilled Nursing Facility" : "Home";
        const riskScore = band === "High" ? 70 + i % 25 : band === "Medium" ? 40 + i % 30 : 8 + i % 32;
        const admissionDate = new Date(Date.UTC(2026, 10, 1 + (i % 20))), dischargeDate = new Date(admissionDate);
        dischargeDate.setUTCDate(dischargeDate.getUTCDate() + stay);
        const followupDueDate = new Date(dischargeDate);
        followupDueDate.setUTCDate(followupDueDate.getUTCDate() + (band === "High" ? 2 : band === "Medium" ? 3 : 5));
        const status = i < 8 ? "Approved" : i < 10 ? "Modified" : i < 12 ? "Rejected" : i < 32 ? "Pending Review" : i < 40 ? "Awaiting AI Analysis" : i < 42 ? "Approved" : (["Modified", "Rejected", "Pending Review", "Awaiting AI Analysis"][i % 4]);
        const doc = doctors.find(d => d.hospitalId === hospitals[h].id && d.department === department) || doctors.find(d => d.hospitalId === hospitals[h].id) || doctors[0], scheduler = schedulers.find(s => s.hospitalId === hospitals[h].id) || schedulers[0];
        const patientCode = `PT-${1001 + i}`, name = `${first[i]} ${last[i % last.length]}`, langs = ["English", "Hindi", "Tamil", "Telugu"], drivers = [{ feature: "priorAdmissions", readable_label: `${prior} prior admissions in 12 months`, impact: .34, direction: "increases" }, { feature: "numMedications", readable_label: `${meds} active medications`, impact: .27, direction: "increases" }, { feature: "lengthOfStay", readable_label: `${stay} days in hospital`, impact: .18, direction: "increases" }, { feature: "numDiagnoses", readable_label: `${diagnoses} active diagnoses`, impact: .12, direction: "increases" }];
        const p = await db.patient.upsert({ where: { patientCode }, create: { patientCode, hospitalId: hospitals[h].id, assignedDoctorId: doc.id, registeredById: scheduler.id, name, age, gender: i % 2 ? "Female" : "Male", phone: `+91-9${String(100000000 + i).slice(-9)}`, language: langs[i % 4], department, healthIssue: `${department.toLowerCase()} follow-up needs`, primaryDiagnosis: department === "Cardiology" ? "Heart failure" : department === "Endocrinology" ? "Type 2 diabetes" : "Chronic condition review", admissionDate, dischargeDate, lengthOfStay: stay, priorAdmissions: prior, emergencyVisits12m: ed, numMedications: meds, numDiagnoses: diagnoses, a1cResult, dischargeDisposition: disposition, riskScore, riskBand: band, topDrivers: JSON.stringify(drivers), status, clinicianName: ["Approved", "Modified"].includes(status) ? doc.name : null, clinicianNotes: ["Approved", "Modified"].includes(status) ? "Reviewed care plan and follow-up needs." : "", decisionTimestamp: ["Approved", "Modified"].includes(status) ? new Date("2026-11-22") : null, rejectionReason: status === "Rejected" ? "Patient has adequate home support" : null, followupStatus: i < 4 ? "Completed" : i < 8 ? "Contacted" : "Not Started", followupDueDate: i === 40 || i === 41 ? new Date("2026-11-24") : followupDueDate, assignedCoordinator: "Care Coordinator" }, update: { name, age, department, riskScore, riskBand: band, status, topDrivers: JSON.stringify(drivers), clinicianName: ["Approved", "Modified"].includes(status) ? doc.name : null, clinicianNotes: ["Approved", "Modified"].includes(status) ? "Reviewed care plan and follow-up needs." : "", decisionTimestamp: ["Approved", "Modified"].includes(status) ? new Date("2026-11-22") : null, rejectionReason: status === "Rejected" ? "Patient has adequate home support" : null, followupStatus: i < 4 ? "Completed" : i < 8 ? "Contacted" : "Not Started", followupDueDate: i === 40 || i === 41 ? new Date("2026-11-24") : followupDueDate } });
        pts.push(p);
        const patientEmail = `${first[i].toLowerCase()}.${last[i % last.length].toLowerCase()}@patient.in`;
        await user(`U-P-${i}`, name, patientEmail, "PATIENT", hospitals[h].id, undefined, undefined, p.id);
        if (status === "Awaiting AI Analysis")
            await db.aIReport.deleteMany({ where: { patientId: p.id } });
        else {
            const reportData = { model: "FALLBACK_TEMPLATE", latencyMs: 2200 + i % 53 * 97, riskSummary: `${band} readmission risk, with ${drivers[0].readable_label} as the leading contributor.`, clinicianReport: `${name} has a predicted ${band.toLowerCase()} 30-day readmission risk. Key contributors include ${drivers.map(d => d.readable_label).join(", ")}. Verify medication reconciliation, confirm the discharge destination and home support, and arrange timely follow-up. Review missing data in the medical record before acting. Clinician review required before action.`, patientReport: patientCopy[langs[i % 4]], redFlags: JSON.stringify(["Symptoms get worse", "Trouble taking medicines"]), source: "FALLBACK_TEMPLATE", doctorApproved: ["Approved", "Modified"].includes(status), approvedById: ["Approved", "Modified"].includes(status) ? doc.id : null, approvedAt: ["Approved", "Modified"].includes(status) ? new Date("2026-11-22") : null, patientReportEdited: status === "Modified" ? (i % 4 === 1 ? "आपके डॉक्टर ने आपकी योजना की समीक्षा की है। कृपया बताए गए कदम अपनाएँ और तबीयत बिगड़ने पर हमें फोन करें।" : "Your doctor has reviewed your plan. Please follow the steps below and call us if you feel worse.") : null };
            await db.aIReport.upsert({ where: { patientId: p.id }, create: { patientId: p.id, ...reportData }, update: reportData });
        }
        for (let j = 0; j < 3; j++)
            await db.medication.upsert({ where: { id: `MED-${i}-${j}` }, create: { id: `MED-${i}-${j}`, patientId: p.id, name: ["Metformin", "Lisinopril", "Atorvastatin"][j], dosage: ["500 mg", "5 mg", "10 mg"][j], frequency: j === 0 ? "Twice daily" : "Once daily", duration: "30 days", rationale: `Medication review for ${department.toLowerCase()} follow-up.`, source: "AI Suggested", status: ["Approved", "Modified"].includes(status) && j === 0 ? "Approved" : "Pending", doctorNote: "" }, update: { status: ["Approved", "Modified"].includes(status) && j === 0 ? "Approved" : "Pending" } });
        const acts = [["Follow-up phone call within 48 hours", "Care Coordinator", "High"], ["Pharmacist-led medication reconciliation", "Pharmacist", "High"], ["Home visit by community nurse within 7 days", "Community Nurse", "Medium"], ["Caregiver education session", "Patient Educator", "Low"]];
        for (let j = 0; j < acts.length; j++) {
            const [action, owner, priority] = acts[j];
            await db.intervention.upsert({ where: { id: `I-${i}-${j}` }, create: { id: `I-${i}-${j}`, patientId: p.id, action, owner, priority, linkedDriver: drivers[j % drivers.length].readable_label, approved: ["Approved", "Modified"].includes(status) && j < 2 }, update: { action, owner, priority, approved: ["Approved", "Modified"].includes(status) && j < 2 } });
        }
        await db.auditEvent.upsert({ where: { id: `AUD-${i}-AI` }, create: { id: `AUD-${i}-AI`, patientId: p.id, actorName: "AI Model", actorRole: "AI_MODEL", action: "Risk score generated", metadata: JSON.stringify({ riskBand: band }) }, update: {} });
        await db.auditEvent.upsert({ where: { id: `AUD-${i}-SEED` }, create: { id: `AUD-${i}-SEED`, patientId: p.id, actorId: doc.id, actorName: doc.name, actorRole: "DOCTOR", action: `Seeded state: ${status}` }, update: {} });
        await db.appointment.upsert({ where: { id: `AP-${i}` }, create: { id: `AP-${i}`, patientId: p.id, doctorId: doc.id, hospitalId: hospitals[h].id, scheduledById: scheduler.id, date: new Date(Date.UTC(2026, 10, 25 + i % 6)), time: `${9 + i % 8}:00`, type: "Follow-up", status: i < 12 ? "Requested" : i < 40 ? "Approved" : i < 55 ? "Completed" : "Rejected" }, update: {} });
    }
    for (let i = 0; i < 8; i++) {
        const p = pts[i];
        const doc = doctors.find(d => d.id === p.assignedDoctorId), scheduler = schedulers.find(s => s.hospitalId === p.hospitalId);
        await db.appointment.upsert({ where: { id: `AP-EXTRA-${i}` }, create: { id: `AP-EXTRA-${i}`, patientId: p.id, doctorId: doc.id, hospitalId: p.hospitalId, scheduledById: scheduler.id, date: new Date(Date.UTC(2026, 10, 26 + i % 4)), time: `${10 + i}:30`, type: "Consultation", status: i < 3 ? "Completed" : "Rejected" }, update: {} });
    }
    for (let i = 0; i < 40; i++)
        await db.aILog.upsert({ where: { id: `LOG-${i}` }, create: { id: `LOG-${i}`, patientId: pts[i].id, hospitalId: pts[i].hospitalId, model: "gemini-2.0-flash", latencyMs: 2200 + (i * 137) % 5200, status: i % 4 === 0 ? "FALLBACK" : "SUCCESS", tokensEstimate: 300 + i * 3 }, update: {} });
    console.log(`Seeded ${hospitals.length} hospitals, ${doctors.length} doctors and ${pts.length} patients.`);
}
main().catch(e => { console.error("Seed failed", e); process.exitCode = 1; }).finally(() => db.$disconnect());
