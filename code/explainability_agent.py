"""
explainability_agent.py
=======================
Patient Risk Explainability Agent

Generates a human-readable, clinically-grounded explanation for every
prediction by:
  1. Computing per-feature contributions using a linear approximation
     (works with any model — LR, RF, XGBoost, LightGBM).
  2. Ranking the top drivers that pushed risk UP and DOWN.
  3. Producing a structured ExplanationResult with:
       - top_risk_factors   : features that increased readmission risk
       - top_protective     : features that decreased readmission risk
       - narrative          : plain-English paragraph for clinicians
       - feature_scores     : full sorted dict of contributions
"""

import logging
from dataclasses import dataclass, field
from typing import Optional

import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)

# ── Clinical labels for encoded feature names ─────────────────────────────────
_FEATURE_LABELS = {
    "number_inpatient":        "Prior inpatient admissions",
    "number_emergency":        "Prior emergency visits",
    "number_outpatient":       "Prior outpatient visits",
    "num_medications":         "Number of medications",
    "num_lab_procedures":      "Lab procedures performed",
    "num_procedures":          "Non-lab procedures",
    "time_in_hospital":        "Days in hospital",
    "num_diagnoses":           "Number of diagnoses",
    "age_mid":                 "Patient age",
    "total_visits":            "Total prior visits",
    "visit_intensity":         "Visit intensity score",
    "medication_load":         "Medication load per day",
    "complexity_score":        "Clinical complexity score",
    "is_diabetic_diag":        "Primary diabetes diagnosis",
    "is_circulatory":          "Circulatory disease diagnosis",
    "is_respiratory":          "Respiratory disease diagnosis",
    "insulin_changed":         "Insulin regimen changed",
    "polypharmacy":            "Polypharmacy (≥10 meds)",
    "inpatient_recurrent":     "Recurrent inpatient admissions",
    "high_inpatient":          "High inpatient history (≥3)",
    "is_A1C_elevated":         "Elevated A1C (poor glycaemic control)",
    "is_glucose_elevated":     "Elevated glucose serum",
    "is_emergency_admit":      "Emergency admission type",
    "is_elective_admit":       "Elective admission type",
    "is_discharged_home":      "Discharged home",
    "high_risk_discharge":     "High-risk discharge destination",
    "diag_count_proxy":        "Comorbidity burden",
    "discharge_disposition_id":"Discharge disposition",
    "admission_type_id":       "Admission type",
}

# Features where a HIGH value means LOWER risk (protective)
_PROTECTIVE_FEATURES = {
    "is_discharged_home", "is_elective_admit",
}


@dataclass
class FeatureFactor:
    name: str           # raw feature name
    label: str          # human-readable label
    value: float        # patient's value for this feature
    contribution: float # signed contribution to risk score
    direction: str      # "risk" | "protective"


@dataclass
class ExplanationResult:
    probability:       float
    risk_level:        str
    top_risk_factors:  list[FeatureFactor]
    top_protective:    list[FeatureFactor]
    narrative:         str
    feature_scores:    dict  # full {feature: contribution}


def _get_feature_importances(model) -> Optional[np.ndarray]:
    """Extract raw importances from any supported model type."""
    # Unwrap CalibratedClassifierCV
    raw = getattr(model, "estimator", model)
    if hasattr(raw, "feature_importances_"):
        return raw.feature_importances_
    if hasattr(raw, "coef_"):
        return raw.coef_[0]
    # Try calibrated estimators list
    if hasattr(model, "calibrated_classifiers_"):
        for cc in model.calibrated_classifiers_:
            base = getattr(cc, "estimator", None)
            if base and hasattr(base, "feature_importances_"):
                return base.feature_importances_
            if base and hasattr(base, "coef_"):
                return base.coef_[0]
    return None


def _label(name: str) -> str:
    """Map raw feature name to a readable clinical label."""
    # Exact match
    if name in _FEATURE_LABELS:
        return _FEATURE_LABELS[name]
    # OHE pattern: feature_value  e.g. insulin_Up, age_[70-80)
    for key, label in _FEATURE_LABELS.items():
        if name.startswith(key + "_"):
            suffix = name[len(key) + 1:]
            return f"{label} = {suffix}"
    return name.replace("_", " ").title()


def _build_narrative(
    prob: float,
    risk_level: str,
    top_risk: list[FeatureFactor],
    top_prot: list[FeatureFactor],
    patient: dict,
) -> str:
    pct = round(prob * 100)
    age = patient.get("age", "unknown age")
    gender = patient.get("gender", "patient")

    lines = [
        f"This {gender.lower()} patient (age {age}) has a predicted "
        f"30-day readmission probability of {pct}%, classified as {risk_level}."
    ]

    if top_risk:
        drivers = ", ".join(f.label.lower() for f in top_risk[:3])
        lines.append(
            f"The primary factors driving elevated risk are: {drivers}."
        )

    if top_prot:
        prot = ", ".join(f.label.lower() for f in top_prot[:2])
        lines.append(
            f"Protective factors that reduce risk include: {prot}."
        )

    # Specific clinical flags
    if int(patient.get("number_inpatient", 0)) >= 3:
        lines.append(
            "High prior inpatient admission count (≥3) is a strong independent "
            "predictor of readmission — consider intensive discharge planning."
        )
    if patient.get("A1Cresult") in (">7", ">8"):
        lines.append(
            "Elevated A1C indicates suboptimal glycaemic control; "
            "endocrinology follow-up is recommended."
        )
    if patient.get("insulin") in ("Up", "Down"):
        lines.append(
            "Insulin dose was adjusted during this encounter — "
            "close outpatient monitoring of blood glucose is advised."
        )
    if int(patient.get("num_medications", 0)) >= 10:
        lines.append(
            "Polypharmacy (≥10 medications) increases complexity and "
            "medication error risk; pharmacist review is recommended."
        )

    # Recommendation
    if risk_level == "High Risk":
        lines.append(
            "RECOMMENDATION: Schedule follow-up within 7 days of discharge. "
            "Consider care coordination and patient education programme."
        )
    elif risk_level == "Medium Risk":
        lines.append(
            "RECOMMENDATION: Outpatient follow-up within 14 days. "
            "Ensure medication reconciliation before discharge."
        )
    else:
        lines.append(
            "RECOMMENDATION: Standard discharge protocol. "
            "Routine follow-up as clinically indicated."
        )

    return " ".join(lines)


def explain(
    patient_input: dict,
    prediction_prob: float,
    risk_level: str,
    model,
    preprocessor,
    top_n: int = 5,
) -> ExplanationResult:
    """
    Generate a full explanation for a single prediction.

    Parameters
    ----------
    patient_input    : raw patient dict (pre-feature-engineering)
    prediction_prob  : probability from predict_single()
    risk_level       : "High Risk" | "Medium Risk" | "Low Risk"
    model            : trained model object
    preprocessor     : fitted PreprocessingPipeline
    top_n            : number of top factors to surface

    Returns
    -------
    ExplanationResult
    """
    from feature_engineering import engineer_features

    # 1. Engineer features and transform
    df = pd.DataFrame([patient_input])
    df_eng = engineer_features(df)
    X = preprocessor.transform(df_eng)
    feature_names = preprocessor.feature_names_out_

    # 2. Get importances
    importances = _get_feature_importances(model)

    if importances is None:
        logger.warning("Model has no extractable importances — using uniform weights.")
        importances = np.ones(len(feature_names))

    # Align length
    n = min(len(importances), len(feature_names), X.shape[1])
    importances = np.array(importances[:n])
    x_vals = X[0, :n]
    feat_names = list(feature_names[:n])

    # 3. Signed contribution = importance × feature_value
    #    For tree models importance is always positive, so we use the
    #    feature value sign to determine direction.
    contributions = importances * x_vals

    # 4. Build sorted dict
    score_dict = {
        feat_names[i]: float(round(contributions[i], 5))
        for i in range(n)
    }
    sorted_scores = dict(
        sorted(score_dict.items(), key=lambda kv: abs(kv[1]), reverse=True)
    )

    # 5. Split into risk-increasing vs protective
    risk_factors = []
    protective   = []

    for fname, contrib in sorted_scores.items():
        # Determine base feature name (strip OHE suffix)
        base = fname
        for key in _PROTECTIVE_FEATURES:
            if fname.startswith(key):
                base = key
                break

        direction = "protective" if (
            (base in _PROTECTIVE_FEATURES and contrib > 0) or
            (base not in _PROTECTIVE_FEATURES and contrib < 0)
        ) else "risk"

        factor = FeatureFactor(
            name=fname,
            label=_label(fname),
            value=float(x_vals[feat_names.index(fname)]),
            contribution=contrib,
            direction=direction,
        )
        if direction == "risk":
            risk_factors.append(factor)
        else:
            protective.append(factor)

    top_risk = sorted(risk_factors, key=lambda f: abs(f.contribution), reverse=True)[:top_n]
    top_prot = sorted(protective,   key=lambda f: abs(f.contribution), reverse=True)[:top_n]

    narrative = _build_narrative(prediction_prob, risk_level, top_risk, top_prot, patient_input)

    return ExplanationResult(
        probability=prediction_prob,
        risk_level=risk_level,
        top_risk_factors=top_risk,
        top_protective=top_prot,
        narrative=narrative,
        feature_scores=sorted_scores,
    )
