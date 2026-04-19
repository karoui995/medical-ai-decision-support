"""Generate a visual HTML report of the preprocessing results."""
import sys, os, json
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "code"))

import pandas as pd
import numpy as np

train = pd.read_csv("data/processed/train.csv")
val   = pd.read_csv("data/processed/val.csv")
test  = pd.read_csv("data/processed/test.csv")

features = [c for c in train.columns if c != "readmitted"]
num_features = train[features].select_dtypes(include=[np.number]).columns.tolist()

# Stats on numeric features
stats = train[num_features].describe().T[["mean","std","min","max"]].round(3)

# Class distribution
splits = {
    "Train": train,
    "Validation": val,
    "Test": test,
}

# Build feature importance proxy: correlation with target
corr = train[num_features + ["readmitted"]].corr()["readmitted"].drop("readmitted").abs().sort_values(ascending=False).head(20)

# ── HTML ──────────────────────────────────────────────────────────────────────
rows_stats = ""
for feat, row in stats.iterrows():
    rows_stats += f"<tr><td>{feat}</td><td>{row['mean']:.3f}</td><td>{row['std']:.3f}</td><td>{row['min']:.3f}</td><td>{row['max']:.3f}</td></tr>\n"

rows_corr = ""
for feat, val_c in corr.items():
    bar_w = int(val_c * 300)
    rows_corr += f"""<tr>
      <td style='width:220px'>{feat}</td>
      <td><div style='background:#4fc3f7;height:18px;width:{bar_w}px;border-radius:3px'></div></td>
      <td>{val_c:.4f}</td>
    </tr>\n"""

split_cards = ""
for name, df in splits.items():
    c0 = int((df["readmitted"]==0).sum())
    c1 = int((df["readmitted"]==1).sum())
    pct1 = c1/len(df)*100
    pct0 = c0/len(df)*100
    split_cards += f"""
    <div class="card">
      <h3>{name} Split</h3>
      <p class="big">{len(df):,}</p><p>samples &times; {df.shape[1]} features</p>
      <div class="bar-wrap">
        <div class="bar-neg" style="width:{pct0:.1f}%">{pct0:.1f}%</div>
        <div class="bar-pos" style="width:{pct1:.1f}%">{pct1:.1f}%</div>
      </div>
      <p style='font-size:12px;margin-top:6px'>
        <span style='color:#81c784'>&#9632; Not readmitted: {c0:,}</span> &nbsp;
        <span style='color:#e57373'>&#9632; Readmitted &lt;30d: {c1:,}</span>
      </p>
    </div>"""

feat_pills = "".join(f"<span class='pill'>{f}</span>" for f in features)

html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Medical AI — Preprocessing Report</title>
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{ font-family: 'Segoe UI', sans-serif; background: #0d1117; color: #c9d1d9; padding: 30px; }}
  h1 {{ color: #58a6ff; font-size: 26px; margin-bottom: 6px; }}
  h2 {{ color: #79c0ff; font-size: 18px; margin: 30px 0 12px; border-bottom: 1px solid #30363d; padding-bottom: 6px; }}
  h3 {{ color: #cdd9e5; font-size: 15px; margin-bottom: 8px; }}
  .subtitle {{ color: #8b949e; font-size: 13px; margin-bottom: 30px; }}
  .cards {{ display: flex; gap: 20px; flex-wrap: wrap; }}
  .card {{ background: #161b22; border: 1px solid #30363d; border-radius: 10px; padding: 20px; min-width: 200px; flex: 1; }}
  .big {{ font-size: 32px; font-weight: bold; color: #58a6ff; }}
  .bar-wrap {{ display: flex; height: 22px; border-radius: 4px; overflow: hidden; margin-top: 10px; }}
  .bar-neg {{ background: #388e3c; display: flex; align-items: center; justify-content: center; font-size: 11px; color: #fff; }}
  .bar-pos {{ background: #c62828; display: flex; align-items: center; justify-content: center; font-size: 11px; color: #fff; }}
  table {{ width: 100%; border-collapse: collapse; font-size: 13px; }}
  th {{ background: #21262d; color: #79c0ff; padding: 8px 12px; text-align: left; }}
  td {{ padding: 6px 12px; border-bottom: 1px solid #21262d; }}
  tr:hover td {{ background: #1c2128; }}
  .pill {{ display: inline-block; background: #21262d; border: 1px solid #30363d; border-radius: 20px;
           padding: 3px 10px; font-size: 11px; margin: 3px; color: #79c0ff; }}
  .step {{ background: #161b22; border-left: 4px solid #58a6ff; padding: 12px 16px; margin: 8px 0; border-radius: 0 8px 8px 0; }}
  .step span {{ color: #58a6ff; font-weight: bold; }}
  .badge {{ display: inline-block; background: #1f6feb; color: #fff; border-radius: 4px; padding: 2px 8px; font-size: 11px; margin-left: 8px; }}
</style>
</head>
<body>

<h1>&#127973; Medical AI — Data Preprocessing Report</h1>
<p class="subtitle">Diabetes 130-US Hospitals Dataset &nbsp;|&nbsp; UCI ML Repository &nbsp;|&nbsp; Binary Readmission Classification</p>

<h2>&#128200; Pipeline Steps</h2>
<div class="step"><span>Step 1</span> — Load dataset (real UCI data or synthetic fallback of 10,000 samples)</div>
<div class="step"><span>Step 2</span> — EDA: shape, missing values, class imbalance, feature distributions</div>
<div class="step"><span>Step 3</span> — Feature Engineering: 20 new clinical features (age_mid, total_visits, complexity_score, ICD-9 flags…)</div>
<div class="step"><span>Step 4</span> — Preprocessing: ICD-9 grouping → mode/median imputation → OneHotEncoding → RobustScaler → RandomOverSampler</div>
<div class="step"><span>Step 5</span> — Save splits to <code>data/processed/</code> + <code>models/preprocessor.joblib</code></div>

<h2>&#128202; Dataset Splits</h2>
<div class="cards">{split_cards}</div>

<h2>&#128269; Top 20 Features by Correlation with Target</h2>
<table>
  <tr><th>Feature</th><th>Correlation Bar</th><th>|r|</th></tr>
  {rows_corr}
</table>

<h2>&#128296; Numerical Feature Statistics (Train set)</h2>
<table>
  <tr><th>Feature</th><th>Mean</th><th>Std</th><th>Min</th><th>Max</th></tr>
  {rows_stats}
</table>

<h2>&#127381; All {len(features)} Encoded Features</h2>
<div style="background:#161b22;border:1px solid #30363d;border-radius:8px;padding:16px">
  {feat_pills}
</div>

<p style="margin-top:30px;color:#484f58;font-size:12px">
  Generated by data_preprocessing.py &nbsp;|&nbsp; Processed files: data/processed/train.csv, val.csv, test.csv
</p>
</body>
</html>"""

out_path = os.path.join(os.path.dirname(__file__), "preprocessing_report.html")
with open(out_path, "w", encoding="utf-8") as f:
    f.write(html)

print(f"Report saved → {out_path}")
