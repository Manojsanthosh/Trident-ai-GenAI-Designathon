"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeRisk = computeRisk;
exports.computeLACE = computeLACE;
function computeRisk(input) {
    const rawTerms = [
        ["priorAdmissions", .42 * (input.priorAdmissions - 1.2), `${input.priorAdmissions} prior admissions in 12 months`],
        ["numMedications", .055 * (input.numMedications - 8), `${input.numMedications} active medications`],
        ["lengthOfStay", .085 * (input.lengthOfStay - 4), `${input.lengthOfStay} days in hospital`],
        ["numDiagnoses", .095 * (input.numDiagnoses - 5), `${input.numDiagnoses} active diagnoses`],
        ["emergencyVisits12m", .30 * (input.emergencyVisits12m - .8), `${input.emergencyVisits12m} emergency visits in 12 months`],
        ["age", .012 * (input.age - 50), `Age ${input.age}`],
        ["a1cResult", .45 * ((input.a1cResult === "High" ? 1 : 0) - .3), `HbA1c result ${input.a1cResult.toLowerCase()}`],
        ["dischargeDisposition", .35 * ((input.dischargeDisposition !== "Home" ? 1 : 0) - .2), `Discharge destination: ${input.dischargeDisposition}`]
    ];
    const terms = rawTerms.map(([feature, impact, label]) => [feature, Math.max(-.4, Math.min(.4, impact)), label]);
    const z = -3.1 + .42 * input.priorAdmissions + .055 * input.numMedications + .085 * input.lengthOfStay + .095 * input.numDiagnoses + .30 * input.emergencyVisits12m + .012 * (input.age - 50) + .45 * (input.a1cResult === "High" ? 1 : 0) + .35 * (input.dischargeDisposition !== "Home" ? 1 : 0);
    const riskScore = Math.round(100 / (1 + Math.exp(-z)));
    const topDrivers = terms.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4).map(([feature, impact, readable_label]) => ({ feature, impact: Number(impact.toFixed(2)), readable_label, direction: impact >= 0 ? "increases" : "decreases" }));
    return { riskScore, riskBand: riskScore >= 70 ? "High" : riskScore >= 40 ? "Medium" : "Low", topDrivers };
}
function computeLACE(x) { const acuity = Math.min(3, x.emergencyVisits12m); const age = x.age >= 85 ? 5 : x.age >= 75 ? 3 : x.age >= 65 ? 2 : x.age >= 55 ? 1 : 0; const comorbidity = Math.min(6, Math.max(0, x.numDiagnoses - 2)); const stay = x.lengthOfStay >= 14 ? 7 : x.lengthOfStay >= 7 ? 5 : x.lengthOfStay >= 4 ? 4 : x.lengthOfStay >= 2 ? 2 : 0; return acuity + age + comorbidity + stay; }
