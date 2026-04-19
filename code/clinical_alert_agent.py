"""
clinical_alert_agent.py
=======================
Clinical Alert Agent

Runs after every prediction and generates structured, actionable clinical
alerts based on:
  - Risk level (High / Medium / Low)
  - Specific patient risk flags (A1C, polypharmacy, prior admissions, etc.)
  - Discharge context (SNF, home, rehab)
  - Medication changes

Each alert has:
  - severity   : CRITICAL | WARNING | INFO
  - category   : GLYCAEMIC | MEDICATION | ADMISSION | DISCHARGE | FOLLOWUP
  - code        : short machine-readable code (e.g. "HIGH_INPATIENT_HISTORY")
  - message     : plain-English alert text for the clinician
  - action      : recommended clinical action

The agent also produces a triage_priority and a discharge_checklist.
"""

import logging
from dataclasses import dataclass, field
from typing import List

logger = logging.getLogger(__name__)

# ── Severity levels ───────────────────────────────────────────────────────────
CRITICAL = "CRITICAL"
WARNING  = "WARNING"
INFO     = "INFO"

# ── Categories ────────────────────────────────────────────────────────────────
CAT_GLYCAEMIC  = "GLYCAEMIC"
CAT_MEDICATION = "MEDICATION"
CAT_ADMISSION  = "ADMISSION_HISTORY"
CAT_DISCHARGE  = "DISCHARGE"
CAT_FOLLOWUP   = "FOLLOW_UP"
CAT_COMPLEXITY = "COMPLEXITY"


@dataclass
class ClinicalAlert:
    severity:  str   # CRITICAL | WARNING | INFO
    category:  str
    code:      str   # machine-readable identifier
    message:   str
    action:    str


@dataclass
class AlertResult:
    patient_summary:    str
    risk_level:         str
    probability:        float
    triage_priority:    str          # P1 | P2 | P3
    alerts:             List[ClinicalAlert]
    discharge_checklist: List[str]
    followup_window:    str          # e.g. "7 days", "14 days", "routine"


# ── Discharge disposition mapping ────────────────────────────────────────────
_DISCHARGE_LABELS = {
    1: "Home / Self Care",
    2: "Short-term Hospital",
    3: "Skilled Nursing Facility",
    4: "Intermediate Care",
    5: "Inpatient Rehabilitation",
    6: "Home Health Care",
    11: "Expired",
    13: "Hospice / Home",
    14: "Hospice / Medical Facility",
    22: "Rehabilitation Facility",
    25: "Not Mapped",
}

_HIGH_RISK_DISCHARGE_IDS = {3, 5, 6, 11, 13, 14, 22}

_ADMISSION_LABELS = {
    1: "Emergency",
    2: "Urgent",
    3: "Elective",
    4: "Newborn",
    5: "Not Available",
    7: "Trauma",
    8: "Not Mapped",
}


def _triage_priority(risk_level: str, alert_count_critical: int) -> str:
    if risk_level == "High Risk" or alert_count_critical >= 2:
        return "P1 — Immediate attention required"
    if risk_level == "Medium Risk" or alert_count_critical == 1:
        return "P2 — Review before discharge"
    return "P3 — Routine discharge"


def _followup_window(risk_level: str) -> str:
    return {
        "High Risk":   "Within 7 days post-discharge",
        "Medium Risk": "Within 14 days post-discharge",
        "Low Risk":    "Routine (30 days or as clinically indicated)",
    }.get(risk_level, "Routine")


def _patient_summary(p: dict, prob: float, risk_level: str) -> str:
    age    = p.get("age", "unknown")
    gender = p.get("gender", "Patient")
    pct    = round(prob * 100)
    return (
        f"{gender}, age {age} | "
        f"Readmission risk: {pct}% ({risk_level}) | "
        f"Hospital stay: {p.get('time_in_hospital', '?')} days | "
        f"Medications: {p.get('num_medications', '?')}"
    )


# ── Rule engine ───────────────────────────────────────────────────────────────
def _evaluate_rules(p: dict, prob: float, risk_level: str) -> List[ClinicalAlert]:
    alerts: List[ClinicalAlert] = []

    n_inpatient  = int(p.get("number_inpatient",  0))
    n_emergency  = int(p.get("number_emergency",  0))
    n_meds       = int(p.get("num_medications",   0))
    n_days       = int(p.get("time_in_hospital",  1))
    n_diagnoses  = int(p.get("num_diagnoses",     1))
    a1c          = p.get("A1Cresult",    "None")
    glucose      = p.get("max_glu_serum","None")
    insulin      = p.get("insulin",      "No")
    change       = p.get("change",       "No")
    diabetes_med = p.get("diabetesMed",  "No")
    diag_1       = str(p.get("diag_1",   ""))
    discharge_id = int(p.get("discharge_disposition_id", 1))
    admit_type   = int(p.get("admission_type_id", 1))

    # ── GLYCAEMIC alerts ──────────────────────────────────────────────────────
    if a1c == ">8":
        alerts.append(ClinicalAlert(
            severity=CRITICAL, category=CAT_GLYCAEMIC,
            code="A1C_VERY_HIGH",
            message="A1C > 8% — very poor glycaemic control detected.",
            action="Urgent endocrinology referral. Adjust insulin/oral agents before discharge.",
        ))
    elif a1c == ">7":
        alerts.append(ClinicalAlert(
            severity=WARNING, category=CAT_GLYCAEMIC,
            code="A1C_ELEVATED",
            message="A1C > 7% — suboptimal glycaemic control.",
            action="Review diabetes management plan. Schedule endocrinology follow-up.",
        ))

    if glucose in (">300",):
        alerts.append(ClinicalAlert(
            severity=CRITICAL, category=CAT_GLYCAEMIC,
            code="GLUCOSE_VERY_HIGH",
            message="Max glucose serum > 300 mg/dL — severe hyperglycaemia.",
            action="Confirm glucose normalisation before discharge. Consider endocrine consult.",
        ))
    elif glucose == ">200":
        alerts.append(ClinicalAlert(
            severity=WARNING, category=CAT_GLYCAEMIC,
            code="GLUCOSE_HIGH",
            message="Max glucose serum > 200 mg/dL — hyperglycaemia noted.",
            action="Monitor blood glucose closely. Adjust medication if needed.",
        ))

    # ── MEDICATION alerts ─────────────────────────────────────────────────────
    if insulin in ("Up", "Down"):
        alerts.append(ClinicalAlert(
            severity=WARNING, category=CAT_MEDICATION,
            code="INSULIN_DOSE_CHANGED",
            message=f"Insulin dose was changed ({insulin}) during this encounter.",
            action="Educate patient on new dosing. Confirm patient/carer understands regimen.",
        ))

    if diabetes_med == "Yes" and change == "Ch":
        alerts.append(ClinicalAlert(
            severity=WARNING, category=CAT_MEDICATION,
            code="DIABETES_MED_CHANGED",
            message="Diabetes medication regimen was modified during this encounter.",
            action="Perform medication reconciliation. Provide updated medication list to patient.",
        ))

    if n_meds >= 15:
        alerts.append(ClinicalAlert(
            severity=WARNING, category=CAT_MEDICATION,
            code="POLYPHARMACY_SEVERE",
            message=f"Severe polypharmacy: {n_meds} medications prescribed.",
            action="Pharmacist review mandatory. Screen for drug interactions and deprescribing opportunities.",
        ))
    elif n_meds >= 10:
        alerts.append(ClinicalAlert(
            severity=INFO, category=CAT_MEDICATION,
            code="POLYPHARMACY",
            message=f"Polypharmacy: {n_meds} medications prescribed.",
            action="Consider pharmacist review before discharge.",
        ))

    # ── ADMISSION HISTORY alerts ──────────────────────────────────────────────
    if n_inpatient >= 3:
        alerts.append(ClinicalAlert(
            severity=CRITICAL, category=CAT_ADMISSION,
            code="HIGH_INPATIENT_HISTORY",
            message=f"Patient has {n_inpatient} prior inpatient admissions — high recurrence risk.",
            action="Activate care coordination. Consider case management referral and social work assessment.",
        ))
    elif n_inpatient >= 1:
        alerts.append(ClinicalAlert(
            severity=WARNING, category=CAT_ADMISSION,
            code="PRIOR_INPATIENT",
            message=f"Patient has {n_inpatient} prior inpatient admission(s).",
            action="Review root cause of prior admissions. Address modifiable risk factors.",
        ))

    if n_emergency >= 2:
        alerts.append(ClinicalAlert(
            severity=WARNING, category=CAT_ADMISSION,
            code="FREQUENT_ED_VISITS",
            message=f"Patient has {n_emergency} prior emergency department visits.",
            action="Investigate ED visit triggers. Consider care navigation programme.",
        ))

    # ── DISCHARGE alerts ──────────────────────────────────────────────────────
    if discharge_id in _HIGH_RISK_DISCHARGE_IDS:
        label = _DISCHARGE_LABELS.get(discharge_id, str(discharge_id))
        alerts.append(ClinicalAlert(
            severity=WARNING, category=CAT_DISCHARGE,
            code="HIGH_RISK_DISCHARGE_DEST",
            message=f"Discharge destination is high-risk: {label}.",
            action="Ensure receiving facility has full clinical handover. Arrange transition-of-care call.",
        ))

    if admit_type == 1:  # Emergency
        alerts.append(ClinicalAlert(
            severity=INFO, category=CAT_ADMISSION,
            code="EMERGENCY_ADMISSION",
            message="Patient was admitted via Emergency — unplanned admission.",
            action="Identify precipitating cause. Address to prevent future emergency presentations.",
        ))

    # ── COMPLEXITY alerts ─────────────────────────────────────────────────────
    if n_diagnoses >= 7:
        alerts.append(ClinicalAlert(
            severity=WARNING, category=CAT_COMPLEXITY,
            code="HIGH_COMORBIDITY",
            message=f"High comorbidity burden: {n_diagnoses} diagnoses recorded.",
            action="Multidisciplinary team review recommended before discharge.",
        ))

    if n_days >= 10:
        alerts.append(ClinicalAlert(
            severity=INFO, category=CAT_COMPLEXITY,
            code="EXTENDED_STAY",
            message=f"Extended hospital stay: {n_days} days.",
            action="Ensure comprehensive discharge summary. Arrange community support if needed.",
        ))

    # ── FOLLOW-UP alerts ──────────────────────────────────────────────────────
    if risk_level == "High Risk":
        alerts.append(ClinicalAlert(
            severity=CRITICAL, category=CAT_FOLLOWUP,
            code="URGENT_FOLLOWUP_REQUIRED",
            message="High readmission risk — urgent post-discharge follow-up required.",
            action="Book outpatient appointment within 7 days. Provide patient with direct contact number.",
        ))
    elif risk_level == "Medium Risk":
        alerts.append(ClinicalAlert(
            severity=WARNING, category=CAT_FOLLOWUP,
            code="FOLLOWUP_14_DAYS",
            message="Moderate readmission risk — follow-up within 14 days recommended.",
            action="Schedule GP or specialist review within 14 days of discharge.",
        ))

    return alerts


def _build_discharge_checklist(p: dict, risk_level: str, alerts: List[ClinicalAlert]) -> List[str]:
    checklist = [
        "✓ Medication reconciliation completed",
        "✓ Discharge summary prepared and sent to GP",
        "✓ Patient education on diabetes self-management provided",
    ]

    codes = {a.code for a in alerts}

    if "INSULIN_DOSE_CHANGED" in codes or "DIABETES_MED_CHANGED" in codes:
        checklist.append("✓ Updated medication list given to patient/carer")
        checklist.append("✓ Insulin injection technique reviewed with patient")

    if "A1C_ELEVATED" in codes or "A1C_VERY_HIGH" in codes:
        checklist.append("✓ Endocrinology referral placed")
        checklist.append("✓ HbA1c target discussed with patient")

    if "POLYPHARMACY" in codes or "POLYPHARMACY_SEVERE" in codes:
        checklist.append("✓ Pharmacist medication review completed")

    if "HIGH_INPATIENT_HISTORY" in codes:
        checklist.append("✓ Case management / social work referral placed")
        checklist.append("✓ Community support services arranged")

    if "HIGH_RISK_DISCHARGE_DEST" in codes:
        checklist.append("✓ Clinical handover to receiving facility completed")

    if risk_level in ("High Risk", "Medium Risk"):
        checklist.append(
            f"✓ Follow-up appointment booked ({_followup_window(risk_level)})"
        )
        checklist.append("✓ Patient given written discharge instructions")
        checklist.append("✓ Emergency contact / when-to-return advice provided")

    return checklist


# ── Public API ────────────────────────────────────────────────────────────────
def generate_alerts(
    patient_input: dict,
    prediction_prob: float,
    risk_level: str,
) -> AlertResult:
    """
    Run the Clinical Alert Agent for a single patient prediction.

    Parameters
    ----------
    patient_input    : raw patient dict
    prediction_prob  : float probability from predict_single()
    risk_level       : "High Risk" | "Medium Risk" | "Low Risk"

    Returns
    -------
    AlertResult with all alerts, triage priority, and discharge checklist
    """
    alerts = _evaluate_rules(patient_input, prediction_prob, risk_level)

    # Sort: CRITICAL first, then WARNING, then INFO
    severity_order = {CRITICAL: 0, WARNING: 1, INFO: 2}
    alerts.sort(key=lambda a: severity_order.get(a.severity, 3))

    n_critical = sum(1 for a in alerts if a.severity == CRITICAL)
    checklist  = _build_discharge_checklist(patient_input, risk_level, alerts)

    return AlertResult(
        patient_summary   = _patient_summary(patient_input, prediction_prob, risk_level),
        risk_level        = risk_level,
        probability       = prediction_prob,
        triage_priority   = _triage_priority(risk_level, n_critical),
        alerts            = alerts,
        discharge_checklist = checklist,
        followup_window   = _followup_window(risk_level),
    )
