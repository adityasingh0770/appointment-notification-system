// Queue policy shared by validation, the server and the registration preview.
export const SENIOR_AGE = 60;
export const GENDERS = Object.freeze(["Female", "Male", "Other", "Prefer not to say"]);

export function priorityLevel(patient) {
    if (patient.emergency === true) return 2;
    if ((Number.isInteger(patient.age) && patient.age >= SENIOR_AGE) ||
        (patient.gender === "Female" && patient.pregnant === true)) return 1;
    // Display snapshots carry the queue rank, without demographic/health details.
    if (Number.isInteger(patient.priorityRank)) return Math.max(0, Math.min(2, patient.priorityRank));
    // Preserve manually prioritised records saved by earlier versions.
    return patient.age == null && patient.gender == null && patient.priority === true ? 1 : 0;
}

export function priorityReasons(patient) {
    const reasons = [];
    if (patient.emergency === true) reasons.push("Emergency");
    if (Number.isInteger(patient.age) && patient.age >= SENIOR_AGE) reasons.push("Senior 60+");
    if (patient.gender === "Female" && patient.pregnant === true) reasons.push("Pregnancy");
    if (!reasons.length && priorityLevel(patient)) reasons.push("Priority");
    return reasons;
}
