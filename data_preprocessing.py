"""
data_preprocessing.py
======================
Standalone script that:
  1. Downloads the UCI Diabetes 130-US Hospitals dataset (or uses synthetic fallback)
  2. Runs feature engineering
  3. Runs the full preprocessing pipeline (impute → encode → scale → oversample)
  4. Saves processed splits to data/processed/
  5. Prints a summary report
"""

import os
import sys
import logging
import numpy as np
import pandas as pd

# Add code/ to path so we can import the project modules
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "code"))

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "data", "processed")
os.makedirs(OUTPUT_DIR, exist_ok=True)


# ─────────────────────────────────────────────────────────────────────────────
# Step 1 — Load data
# ─────────────────────────────────────────────────────────────────────────────
def load_raw_data():
    from data_loader import load_data, generate_synthetic_data, LOCAL_PATH

    logger.info("=" * 60)
    logger.info("STEP 1 — Loading dataset")
    logger.info("=" * 60)

    try:
        df = load_data(LOCAL_PATH)
        logger.info("Real dataset loaded successfully.")
    except Exception as e:
        logger.warning("Could not load real data (%s). Using synthetic fallback.", e)
        df = generate_synthetic_data(n_samples=10000)
        logger.info("Synthetic dataset generated: %s rows", len(df))

    return df


# ─────────────────────────────────────────────────────────────────────────────
# Step 2 — EDA summary (no plots, just stats)
# ─────────────────────────────────────────────────────────────────────────────
def eda_summary(df: pd.DataFrame):
    logger.info("=" * 60)
    logger.info("STEP 2 — EDA Summary")
    logger.info("=" * 60)

    print("\n── Shape ──────────────────────────────────────────────────")
    print(f"  Rows: {df.shape[0]:,}   Columns: {df.shape[1]}")

    print("\n── Target distribution ────────────────────────────────────")
    vc = df["readmitted"].value_counts()
    for label, count in vc.items():
        pct = count / len(df) * 100
        print(f"  {label} ({'Readmitted <30d' if label == 1 else 'Not readmitted'}): {count:,} ({pct:.1f}%)")

    print("\n── Missing values (top 10) ────────────────────────────────")
    missing = df.isnull().sum().sort_values(ascending=False)
    missing = missing[missing > 0]
    if missing.empty:
        print("  No missing values.")
    else:
        for col, cnt in missing.head(10).items():
            print(f"  {col:<35} {cnt:>6,}  ({cnt/len(df)*100:.1f}%)")

    print("\n── Numerical feature stats ────────────────────────────────")
    num_cols = df.select_dtypes(include=[np.number]).columns.tolist()
    if "readmitted" in num_cols:
        num_cols.remove("readmitted")
    print(df[num_cols].describe().T[["mean", "std", "min", "max"]].round(2).to_string())

    print("\n── Categorical feature cardinality ────────────────────────")
    cat_cols = df.select_dtypes(include=["object", "category"]).columns.tolist()
    for col in cat_cols:
        print(f"  {col:<35} {df[col].nunique():>4} unique values")


# ─────────────────────────────────────────────────────────────────────────────
# Step 3 — Feature engineering
# ─────────────────────────────────────────────────────────────────────────────
def run_feature_engineering(df: pd.DataFrame) -> pd.DataFrame:
    from feature_engineering import engineer_features, NEW_NUMERICAL_FEATURES, NEW_BINARY_FEATURES

    logger.info("=" * 60)
    logger.info("STEP 3 — Feature Engineering")
    logger.info("=" * 60)

    df_eng = engineer_features(df)

    new_feats = NEW_NUMERICAL_FEATURES + NEW_BINARY_FEATURES
    print("\n── Engineered features summary ────────────────────────────")
    print(df_eng[[f for f in new_feats if f in df_eng.columns]].describe().T[["mean", "min", "max"]].round(3).to_string())

    return df_eng


# ─────────────────────────────────────────────────────────────────────────────
# Step 4 — Preprocessing pipeline
# ─────────────────────────────────────────────────────────────────────────────
def run_preprocessing(df: pd.DataFrame):
    from preprocessing import PreprocessingPipeline

    logger.info("=" * 60)
    logger.info("STEP 4 — Preprocessing (impute → encode → scale → oversample)")
    logger.info("=" * 60)

    pipeline = PreprocessingPipeline(test_size=0.15, val_size=0.15, smote_ratio=0.3)
    X_train, X_val, X_test, y_train, y_val, y_test = pipeline.fit_transform(df)

    print("\n── Split sizes ────────────────────────────────────────────")
    print(f"  Train : {X_train.shape[0]:>6,} samples  ×  {X_train.shape[1]} features")
    print(f"  Val   : {X_val.shape[0]:>6,} samples  ×  {X_val.shape[1]} features")
    print(f"  Test  : {X_test.shape[0]:>6,} samples  ×  {X_test.shape[1]} features")

    print("\n── Class balance after oversampling ───────────────────────")
    unique, counts = np.unique(y_train, return_counts=True)
    for u, c in zip(unique, counts):
        print(f"  Class {u}: {c:,}  ({c/len(y_train)*100:.1f}%)")

    print(f"\n── Feature names ({len(pipeline.feature_names_out_)} total) ──────────────────────────")
    for i, name in enumerate(pipeline.feature_names_out_[:20]):
        print(f"  [{i:>3}] {name}")
    if len(pipeline.feature_names_out_) > 20:
        print(f"  ... and {len(pipeline.feature_names_out_) - 20} more")

    return pipeline, X_train, X_val, X_test, y_train, y_val, y_test


# ─────────────────────────────────────────────────────────────────────────────
# Step 5 — Save processed data
# ─────────────────────────────────────────────────────────────────────────────
def save_processed_data(pipeline, X_train, X_val, X_test, y_train, y_val, y_test):
    logger.info("=" * 60)
    logger.info("STEP 5 — Saving processed splits")
    logger.info("=" * 60)

    feature_names = pipeline.feature_names_out_

    splits = {
        "train": (X_train, y_train),
        "val":   (X_val,   y_val),
        "test":  (X_test,  y_test),
    }

    for split_name, (X, y) in splits.items():
        df_out = pd.DataFrame(X, columns=feature_names)
        df_out["readmitted"] = y
        path = os.path.join(OUTPUT_DIR, f"{split_name}.csv")
        df_out.to_csv(path, index=False)
        logger.info("Saved %s → %s  (%d rows)", split_name, path, len(df_out))

    # Save preprocessor
    models_dir = os.path.join(os.path.dirname(__file__), "models")
    os.makedirs(models_dir, exist_ok=True)
    preprocessor_path = os.path.join(models_dir, "preprocessor.joblib")
    pipeline.save(preprocessor_path)

    print(f"\n── Output files ───────────────────────────────────────────")
    for f in os.listdir(OUTPUT_DIR):
        fpath = os.path.join(OUTPUT_DIR, f)
        size_kb = os.path.getsize(fpath) / 1024
        print(f"  {f:<20} {size_kb:>8.1f} KB")
    print(f"  preprocessor.joblib  → {preprocessor_path}")


# ─────────────────────────────────────────────────────────────────────────────
# Main
# ─────────────────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    print("\n" + "=" * 60)
    print("  MEDICAL AI — DATA PREPROCESSING PIPELINE")
    print("=" * 60)

    df_raw = load_raw_data()
    eda_summary(df_raw)
    df_engineered = run_feature_engineering(df_raw)
    pipeline, X_train, X_val, X_test, y_train, y_val, y_test = run_preprocessing(df_engineered)
    save_processed_data(pipeline, X_train, X_val, X_test, y_train, y_val, y_test)

    print("\n" + "=" * 60)
    print("  PREPROCESSING COMPLETE")
    print("=" * 60 + "\n")
