import React, { useState, useCallback, useEffect, useRef } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip,
  ResponsiveContainer, Cell, PieChart, Pie,
} from "recharts";

const API = (typeof import.meta !== "undefined" && import.meta.env?.VITE_API_URL) || "http://localhost:8000";

// ─── constants ────────────────────────────────────────────────────────────────
const SEV = {
  CRITICAL: { color:"#ef4444", bg:"rgba(239,68,68,.08)",  glow:"rgba(239,68,68,.25)", icon:"🚨", label:"Critical" },
  WARNING:  { color:"#f59e0b", bg:"rgba(245,158,11,.08)", glow:"rgba(245,158,11,.25)", icon:"⚠️", label:"Warning"  },
  INFO:     { color:"#3b82f6", bg:"rgba(59,130,246,.08)", glow:"rgba(59,130,246,.25)", icon:"ℹ️", label:"Info"     },
};
const RISK = {
  "High Risk":   { color:"#ef4444", bg:"rgba(239,68,68,.07)",   glow:"0 0 40px rgba(239,68,68,.15)",   grade:"H" },
  "Medium Risk": { color:"#f59e0b", bg:"rgba(245,158,11,.07)",  glow:"0 0 40px rgba(245,158,11,.15)",  grade:"M" },
  "Low Risk":    { color:"#10b981", bg:"rgba(16,185,129,.07)",  glow:"0 0 40px rgba(16,185,129,.15)",  grade:"L" },
};
const CAT = {
  GLYCAEMIC:        { icon:"🩸", label:"Glycaemic"        },
  MEDICATION:       { icon:"💊", label:"Medication"       },
  ADMISSION_HISTORY:{ icon:"🏥", label:"Admission History"},
  DISCHARGE:        { icon:"🚪", label:"Discharge"        },
  FOLLOW_UP:        { icon:"📅", label:"Follow-Up"        },
  COMPLEXITY:       { icon:"🧩", label:"Complexity"       },
};
const AGE_OPTS = ["[0-10)","[10-20)","[20-30)","[30-40)","[40-50)","[50-60)","[60-70)","[70-80)","[80-90)","[90-100)"];
const DEFAULTS = {
  age:"[70-80)", race:"Caucasian", gender:"Male",
  time_in_hospital:8, num_lab_procedures:55, num_procedures:2,
  num_medications:14, num_diagnoses:7,
  number_outpatient:1, number_emergency:2, number_inpatient:3,
  diag_1:"250", diag_2:"401", diag_3:"428",
  A1Cresult:">8", max_glu_serum:">200",
  admission_type_id:1, discharge_disposition_id:3,
  insulin:"Up", change:"Ch", diabetesMed:"Yes",
};

// ─── CSS ──────────────────────────────────────────────────────────────────────
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&display=swap');

*, *::before, *::after { box-sizing:border-box; margin:0; padding:0; }
:root {
  --void:#050a14; --deep:#080f1e; --panel:#0c1424; --card:#101828;
  --card2:#141f30; --input:#0e1a2e; --bdr:rgba(255,255,255,.06);
  --bdr2:rgba(255,255,255,.10); --text:#e8edf8; --mid:#7a8aaa;
  --muted:#3a4a65; --accent:#3b82f6; --teal:#10b981;
  --gold:#f59e0b; --red:#ef4444; --purple:#8b5cf6;
  --r:12px; --r-sm:8px;
  --sans:'Inter',system-ui,sans-serif;
  --mono:'JetBrains Mono',monospace;
}
html,body,#root { height:100%; }
::-webkit-scrollbar { width:4px; height:4px; }
::-webkit-scrollbar-track { background:transparent; }
::-webkit-scrollbar-thumb { background:var(--bdr2); border-radius:2px; }

/* ── shell ── */
.d-shell { min-height:100vh; background:var(--void); color:var(--text);
  font-family:var(--sans); font-size:14px; display:flex; flex-direction:column; }

/* ── topbar ── */
.d-top { height:56px; background:var(--deep); border-bottom:1px solid var(--bdr);
  display:flex; align-items:center; justify-content:space-between;
  padding:0 1.5rem; position:sticky; top:0; z-index:200;
  backdrop-filter:blur(12px); }
.d-logo { display:flex; align-items:center; gap:10px; }
.d-logo-icon { width:34px; height:34px; border-radius:10px;
  background:linear-gradient(135deg,var(--accent),var(--purple));
  display:flex; align-items:center; justify-content:center; font-size:17px;
  box-shadow:0 0 16px rgba(59,130,246,.3); }
.d-logo-text { font-size:15px; font-weight:700; letter-spacing:-.01em; }
.d-logo-text span { color:var(--accent); }
.d-logo-sub { font-size:10px; color:var(--muted); font-family:var(--mono);
  letter-spacing:.1em; margin-top:1px; }
.d-back { display:flex; align-items:center; gap:6px; padding:7px 14px;
  border-radius:var(--r-sm); border:1px solid var(--bdr2); background:transparent;
  color:var(--mid); font-size:12px; font-weight:500; cursor:pointer;
  transition:all .15s; }
.d-back:hover { border-color:var(--accent); color:var(--accent);
  background:rgba(59,130,246,.07); }

/* ── layout ── */
.d-layout { display:grid; grid-template-columns:380px 1fr; flex:1; min-height:0; }
.d-left { background:var(--panel); border-right:1px solid var(--bdr);
  overflow-y:auto; display:flex; flex-direction:column; }
.d-right { overflow-y:auto; background:var(--void); }

/* ── form header ── */
.d-form-hdr { padding:1.2rem 1.2rem .8rem; border-bottom:1px solid var(--bdr); }
.d-form-title { font-size:13px; font-weight:700; color:var(--text); margin-bottom:3px; }
.d-form-sub { font-size:11px; color:var(--muted); }

/* ── accordion steps ── */
.d-steps { padding:.6rem; flex:1; }
.d-step { border:1px solid var(--bdr); border-radius:var(--r); margin-bottom:.5rem;
  overflow:hidden; transition:border-color .2s; }
.d-step.open { border-color:var(--bdr2); }
.d-step-hdr { display:flex; align-items:center; gap:.7rem; padding:.7rem .9rem;
  cursor:pointer; user-select:none; transition:background .15s; }
.d-step-hdr:hover { background:rgba(255,255,255,.02); }
.d-step-num { width:24px; height:24px; border-radius:50%; border:1.5px solid var(--muted);
  display:flex; align-items:center; justify-content:center;
  font-size:10px; font-weight:700; color:var(--muted); flex-shrink:0;
  transition:all .2s; font-family:var(--mono); }
.d-step.open .d-step-num { border-color:var(--accent); color:var(--accent);
  background:rgba(59,130,246,.1); }
.d-step-label { font-size:12px; font-weight:600; color:var(--mid); flex:1; }
.d-step.open .d-step-label { color:var(--text); }
.d-step-icon { font-size:14px; }
.d-step-chevron { font-size:10px; color:var(--muted); transition:transform .2s; }
.d-step.open .d-step-chevron { transform:rotate(180deg); }
.d-step-body { padding:0 .9rem .9rem; display:none; }
.d-step.open .d-step-body { display:block; }

/* ── fields ── */
.d-fld { margin-bottom:.6rem; }
.d-fld label { display:flex; align-items:center; gap:5px; font-size:10.5px;
  font-weight:600; color:var(--mid); text-transform:uppercase;
  letter-spacing:.06em; margin-bottom:4px; }
.d-fld label .d-tip { font-size:9px; color:var(--muted); font-weight:400;
  text-transform:none; letter-spacing:0; }
.d-fld input, .d-fld select {
  width:100%; background:var(--input); border:1.5px solid var(--bdr);
  border-radius:var(--r-sm); color:var(--text); font-family:var(--mono);
  font-size:12px; padding:8px 10px; outline:none;
  transition:border-color .18s, box-shadow .18s; appearance:none; }
.d-fld input:focus, .d-fld select:focus {
  border-color:var(--accent); box-shadow:0 0 0 3px rgba(59,130,246,.12); }
.d-fld input[type=range] { padding:4px 0; cursor:pointer; accent-color:var(--accent); }
.d-g2 { display:grid; grid-template-columns:1fr 1fr; gap:0 .5rem; }
.d-g3 { display:grid; grid-template-columns:1fr 1fr 1fr; gap:0 .5rem; }

/* range with value display */
.d-range-wrap { display:flex; align-items:center; gap:.5rem; }
.d-range-wrap input { flex:1; }
.d-range-val { font-family:var(--mono); font-size:12px; font-weight:600;
  color:var(--accent); min-width:28px; text-align:right; }

/* ── run button ── */
.d-run-wrap { padding:.8rem 1.2rem 1.2rem; border-top:1px solid var(--bdr); }
.d-run { width:100%; padding:13px; border:none; border-radius:var(--r);
  background:linear-gradient(135deg,var(--accent),var(--purple));
  color:#fff; font-size:13px; font-weight:700; letter-spacing:.08em;
  cursor:pointer; transition:opacity .2s, transform .15s;
  box-shadow:0 4px 24px rgba(59,130,246,.3); display:flex;
  align-items:center; justify-content:center; gap:8px; }
.d-run:hover:not(:disabled) { opacity:.88; transform:translateY(-1px); }
.d-run:disabled { opacity:.4; cursor:not-allowed; transform:none; }
.d-spin { width:14px; height:14px; border:2px solid rgba(255,255,255,.3);
  border-top-color:#fff; border-radius:50%;
  animation:d-rot .65s linear infinite; flex-shrink:0; }
@keyframes d-rot { to { transform:rotate(360deg); } }

/* ── right panel ── */
.d-right-inner { padding:1.4rem; display:flex; flex-direction:column; gap:1.2rem; }

/* ── empty state ── */
.d-empty { display:flex; flex-direction:column; align-items:center;
  justify-content:center; min-height:60vh; gap:1rem; text-align:center;
  padding:2rem; }
.d-empty-ring { width:100px; height:100px; border-radius:50%;
  border:2px dashed var(--muted); display:flex; align-items:center;
  justify-content:center; font-size:2.5rem; opacity:.4; }
.d-empty-h { font-size:1.1rem; font-weight:600; color:var(--mid); }
.d-empty-p { font-size:12px; color:var(--muted); max-width:280px; line-height:1.7; }
.d-empty-steps { display:flex; gap:.5rem; flex-wrap:wrap; justify-content:center;
  margin-top:.5rem; }
.d-empty-step { background:var(--card); border:1px solid var(--bdr);
  border-radius:var(--r-sm); padding:.5rem .9rem; font-size:11px; color:var(--mid); }

/* ── risk hero ── */
.d-hero { border-radius:16px; padding:1.6rem; position:relative; overflow:hidden; }
.d-hero::before { content:''; position:absolute; inset:0;
  background:radial-gradient(ellipse at 80% 50%, var(--hero-glow,rgba(59,130,246,.15)) 0%, transparent 70%);
  pointer-events:none; }
.d-hero-grid { display:grid; grid-template-columns:auto 1fr auto; gap:1.2rem; align-items:center; }
.d-gauge { position:relative; width:110px; height:110px; flex-shrink:0; }
.d-gauge svg { transform:rotate(-90deg); }
.d-gauge-label { position:absolute; inset:0; display:flex; flex-direction:column;
  align-items:center; justify-content:center; }
.d-gauge-pct { font-size:1.6rem; font-weight:800; line-height:1; font-family:var(--mono); }
.d-gauge-sub { font-size:8px; color:var(--muted); text-transform:uppercase;
  letter-spacing:.1em; margin-top:2px; }
.d-hero-info { }
.d-hero-risk { font-size:1.3rem; font-weight:800; letter-spacing:-.01em; }
.d-hero-triage { display:inline-flex; align-items:center; gap:5px; margin-top:6px;
  padding:4px 12px; border-radius:20px; border:1px solid currentColor;
  font-size:11px; font-weight:700; font-family:var(--mono); }
.d-hero-meta { font-size:11px; color:var(--mid); margin-top:8px; line-height:1.7; }
.d-hero-followup { text-align:right; }
.d-hero-fw-label { font-size:9px; color:var(--muted); text-transform:uppercase;
  letter-spacing:.1em; margin-bottom:4px; }
.d-hero-fw-val { font-size:12px; font-weight:600; color:var(--text); }

/* ── summary row ── */
.d-summary { display:grid; grid-template-columns:repeat(5,1fr); gap:.6rem; }
.d-sum-card { background:var(--card); border:1px solid var(--bdr);
  border-radius:var(--r-sm); padding:.8rem; text-align:center;
  transition:border-color .2s; }
.d-sum-card:hover { border-color:var(--bdr2); }
.d-sum-v { font-size:1.5rem; font-weight:800; font-family:var(--mono); line-height:1; }
.d-sum-k { font-size:9px; color:var(--muted); text-transform:uppercase;
  letter-spacing:.07em; margin-top:4px; }

/* ── tabs ── */
.d-tabs { display:flex; gap:2px; background:var(--card); border-radius:var(--r);
  padding:4px; border:1px solid var(--bdr); }
.d-tab { flex:1; padding:9px 12px; border:none; border-radius:var(--r-sm);
  background:transparent; color:var(--mid); font-size:12px; font-weight:600;
  cursor:pointer; transition:all .18s; display:flex; align-items:center;
  justify-content:center; gap:6px; }
.d-tab:hover { color:var(--text); background:rgba(255,255,255,.04); }
.d-tab.active { background:var(--card2); color:var(--text);
  box-shadow:0 1px 4px rgba(0,0,0,.3); }
.d-tab-badge { font-size:10px; padding:1px 7px; border-radius:10px;
  font-family:var(--mono); font-weight:700; }

/* ── section card ── */
.d-sec { background:var(--card); border:1px solid var(--bdr); border-radius:var(--r); }
.d-sec-hdr { padding:.9rem 1.1rem; border-bottom:1px solid var(--bdr);
  display:flex; align-items:center; justify-content:space-between; }
.d-sec-title { font-size:12px; font-weight:700; color:var(--text);
  display:flex; align-items:center; gap:7px; }
.d-sec-body { padding:1rem 1.1rem; }

/* ── alert cards ── */
.d-alert { border-radius:var(--r-sm); border:1px solid; margin-bottom:.5rem;
  overflow:hidden; transition:all .18s; cursor:pointer; }
.d-alert:last-child { margin-bottom:0; }
.d-alert-hdr { display:flex; align-items:center; gap:.7rem; padding:.75rem 1rem; }
.d-alert-sev-dot { width:8px; height:8px; border-radius:50%; flex-shrink:0; }
.d-alert-cat { font-size:13px; flex-shrink:0; }
.d-alert-msg { flex:1; font-size:12.5px; color:var(--text); font-weight:500; }
.d-alert-chevron { font-size:10px; color:var(--muted); transition:transform .2s; flex-shrink:0; }
.d-alert.expanded .d-alert-chevron { transform:rotate(180deg); }
.d-alert-body { padding:.6rem 1rem .85rem 2.8rem; border-top:1px solid rgba(255,255,255,.04); }
.d-alert-action { font-size:12px; color:var(--mid); line-height:1.7;
  padding:.5rem .8rem; background:rgba(255,255,255,.03); border-radius:6px;
  border-left:2px solid; }
.d-alert-code { font-family:var(--mono); font-size:9px; color:var(--muted);
  margin-top:.4rem; }

/* severity filter pills */
.d-sev-filters { display:flex; gap:.4rem; flex-wrap:wrap; }
.d-sev-pill { padding:5px 13px; border-radius:20px; border:1px solid;
  font-size:11px; font-weight:600; cursor:pointer; transition:all .15s;
  background:transparent; display:flex; align-items:center; gap:5px; }

/* ── checklist ── */
.d-checklist { display:flex; flex-direction:column; gap:.3rem; }
.d-check { display:flex; align-items:flex-start; gap:.7rem; padding:.6rem .8rem;
  border-radius:var(--r-sm); transition:background .15s; cursor:pointer; }
.d-check:hover { background:rgba(255,255,255,.03); }
.d-check-box { width:18px; height:18px; border-radius:5px; border:1.5px solid var(--muted);
  flex-shrink:0; display:flex; align-items:center; justify-content:center;
  transition:all .18s; margin-top:1px; }
.d-check.done .d-check-box { background:var(--teal); border-color:var(--teal); }
.d-check-tick { color:#fff; font-size:10px; font-weight:700; }
.d-check-text { font-size:12.5px; color:var(--mid); line-height:1.6; transition:color .18s; }
.d-check.done .d-check-text { color:var(--muted); text-decoration:line-through; }
.d-check-progress { display:flex; align-items:center; gap:.7rem; margin-top:.5rem; }
.d-check-bar-wrap { flex:1; height:5px; background:var(--bdr); border-radius:3px; overflow:hidden; }
.d-check-bar { height:100%; background:var(--teal); border-radius:3px; transition:width .4s ease; }
.d-check-pct { font-family:var(--mono); font-size:11px; color:var(--teal); font-weight:600; }

/* ── narrative ── */
.d-narrative { background:rgba(59,130,246,.05); border:1px solid rgba(59,130,246,.15);
  border-left:3px solid var(--accent); border-radius:var(--r-sm);
  padding:1rem 1.2rem; font-size:13px; color:var(--mid); line-height:1.85; }

/* ── factor bars ── */
.d-factor { display:flex; align-items:center; gap:.7rem; padding:.4rem 0;
  border-bottom:1px solid rgba(255,255,255,.03); }
.d-factor:last-child { border-bottom:none; }
.d-factor-rank { font-family:var(--mono); font-size:10px; color:var(--muted);
  width:18px; text-align:center; flex-shrink:0; }
.d-factor-label { font-size:12px; color:var(--text); width:200px; flex-shrink:0;
  white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.d-factor-track { flex:1; height:10px; background:rgba(255,255,255,.05);
  border-radius:5px; overflow:hidden; }
.d-factor-fill { height:100%; border-radius:5px; transition:width .5s cubic-bezier(.4,0,.2,1); }
.d-factor-val { font-family:var(--mono); font-size:10px; color:var(--muted);
  width:60px; text-align:right; flex-shrink:0; }

/* ── factor toggle ── */
.d-factor-toggle { display:flex; gap:4px; background:var(--input);
  border-radius:var(--r-sm); padding:3px; border:1px solid var(--bdr); }
.d-ftog { flex:1; padding:6px 10px; border:none; border-radius:6px;
  background:transparent; color:var(--mid); font-size:11px; font-weight:600;
  cursor:pointer; transition:all .15s; }
.d-ftog.active { background:var(--card2); color:var(--text); }

/* ── pie chart legend ── */
.d-pie-legend { display:flex; flex-direction:column; gap:.4rem; justify-content:center; }
.d-pie-leg-row { display:flex; align-items:center; gap:.5rem; font-size:11.5px; }
.d-pie-leg-dot { width:10px; height:10px; border-radius:50%; flex-shrink:0; }

/* ── error ── */
.d-error { background:rgba(239,68,68,.08); border:1px solid rgba(239,68,68,.25);
  border-radius:var(--r-sm); padding:.75rem 1rem; color:#fca5a5;
  font-size:12px; display:flex; gap:.5rem; align-items:flex-start; }

/* ── animations ── */
@keyframes d-fade-up { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:none} }
.d-anim  { animation:d-fade-up .35s ease both; }
.d-a1 { animation-delay:.05s; }
.d-a2 { animation-delay:.10s; }
.d-a3 { animation-delay:.15s; }
.d-a4 { animation-delay:.20s; }

@media(max-width:860px) {
  .d-layout { grid-template-columns:1fr; }
  .d-left { border-right:none; border-bottom:1px solid var(--bdr); max-height:60vh; }
  .d-summary { grid-template-columns:repeat(3,1fr); }
  .d-hero-grid { grid-template-columns:auto 1fr; }
  .d-hero-followup { display:none; }
}
`;

// ─── SVG Gauge ────────────────────────────────────────────────────────────────
function Gauge({ prob, color }) {
  const pct  = Math.round(prob * 100);
  const r    = 46;
  const circ = 2 * Math.PI * r;
  const dash = (pct / 100) * circ;
  return (
    <div className="d-gauge">
      <svg width="110" height="110" viewBox="0 0 110 110">
        <circle cx="55" cy="55" r={r} fill="none"
          stroke="rgba(255,255,255,.06)" strokeWidth="10" />
        <circle cx="55" cy="55" r={r} fill="none"
          stroke={color} strokeWidth="10" strokeLinecap="round"
          strokeDasharray={`${dash} ${circ}`}
          style={{ transition:"stroke-dasharray .8s cubic-bezier(.4,0,.2,1)", filter:`drop-shadow(0 0 6px ${color})` }} />
      </svg>
      <div className="d-gauge-label">
        <div className="d-gauge-pct" style={{ color }}>{pct}%</div>
        <div className="d-gauge-sub">risk</div>
      </div>
    </div>
  );
}

// ─── Field ────────────────────────────────────────────────────────────────────
function Fld({ label, tip, name, value, onChange, type="number", opts, min, max, range }) {
  if (range) {
    return (
      <div className="d-fld">
        <label>{label} {tip && <span className="d-tip">{tip}</span>}</label>
        <div className="d-range-wrap">
          <input type="range" name={name} value={value} min={min} max={max} onChange={onChange} />
          <span className="d-range-val">{value}</span>
        </div>
      </div>
    );
  }
  return (
    <div className="d-fld">
      <label>{label} {tip && <span className="d-tip">{tip}</span>}</label>
      {opts
        ? <select name={name} value={value} onChange={onChange}>
            {opts.map(([v,l]) => <option key={v} value={v}>{l||v}</option>)}
          </select>
        : <input type={type} name={name} value={value} min={min} max={max} onChange={onChange} />}
    </div>
  );
}

// ─── Accordion Step ───────────────────────────────────────────────────────────
function Step({ num, icon, label, open, onToggle, children }) {
  return (
    <div className={`d-step ${open ? "open" : ""}`}>
      <div className="d-step-hdr" onClick={onToggle}>
        <div className="d-step-num">{num}</div>
        <span className="d-step-icon">{icon}</span>
        <span className="d-step-label">{label}</span>
        <span className="d-step-chevron">▼</span>
      </div>
      <div className="d-step-body">{children}</div>
    </div>
  );
}

// ─── Risk Hero ────────────────────────────────────────────────────────────────
function RiskHero({ alerts }) {
  const cfg = RISK[alerts.risk_level] || RISK["Low Risk"];
  return (
    <div className="d-hero d-anim" style={{ background: cfg.bg, boxShadow: cfg.glow, "--hero-glow": cfg.bg }}>
      <div className="d-hero-grid">
        <Gauge prob={alerts.probability} color={cfg.color} />
        <div className="d-hero-info">
          <div className="d-hero-risk" style={{ color: cfg.color }}>{alerts.risk_level}</div>
          <div className="d-hero-triage" style={{ color: cfg.color, borderColor: `${cfg.color}55` }}>
            {alerts.triage_priority}
          </div>
          <div className="d-hero-meta">{alerts.patient_summary}</div>
        </div>
        <div className="d-hero-followup">
          <div className="d-hero-fw-label">Follow-up</div>
          <div className="d-hero-fw-val">{alerts.followup_window}</div>
        </div>
      </div>
    </div>
  );
}

// ─── Summary Row ──────────────────────────────────────────────────────────────
function SummaryRow({ result }) {
  const ac = result.alerts.alerts;
  const items = [
    { v: ac.filter(a=>a.severity==="CRITICAL").length, k:"Critical",  c:"#ef4444" },
    { v: ac.filter(a=>a.severity==="WARNING").length,  k:"Warnings",  c:"#f59e0b" },
    { v: ac.filter(a=>a.severity==="INFO").length,     k:"Info",      c:"#3b82f6" },
    { v: result.alerts.discharge_checklist.length,     k:"Checklist", c:"#10b981" },
    { v: result.explanation.top_risk_factors.length,   k:"Drivers",   c:"#8b5cf6" },
  ];
  return (
    <div className="d-summary d-anim d-a1">
      {items.map(({ v, k, c }) => (
        <div className="d-sum-card" key={k} style={{ borderColor:`${c}22` }}>
          <div className="d-sum-v" style={{ color:c }}>{v}</div>
          <div className="d-sum-k">{k}</div>
        </div>
      ))}
    </div>
  );
}

// ─── Alert Card ───────────────────────────────────────────────────────────────
function AlertCard({ alert }) {
  const [open, setOpen] = useState(false);
  const cfg = SEV[alert.severity] || SEV.INFO;
  const cat = CAT[alert.category] || { icon:"⚕", label: alert.category };
  return (
    <div className={`d-alert ${open?"expanded":""}`}
         style={{ borderColor:`${cfg.color}30`, background: open ? cfg.bg : "transparent" }}
         onClick={() => setOpen(o=>!o)}>
      <div className="d-alert-hdr">
        <div className="d-alert-sev-dot" style={{ background:cfg.color, boxShadow:`0 0 6px ${cfg.color}` }} />
        <span className="d-alert-cat">{cat.icon}</span>
        <span className="d-alert-msg">{alert.message}</span>
        <span style={{ fontSize:9, padding:"2px 8px", borderRadius:10, border:`1px solid ${cfg.color}55`,
          color:cfg.color, fontFamily:"var(--mono)", fontWeight:700, flexShrink:0 }}>
          {alert.severity}
        </span>
        <span className="d-alert-chevron">▼</span>
      </div>
      {open && (
        <div className="d-alert-body">
          <div className="d-alert-action" style={{ borderLeftColor: cfg.color }}>
            <strong style={{ color:cfg.color }}>Action: </strong>{alert.action}
          </div>
          <div className="d-alert-code">CODE: {alert.code} · {cat.label}</div>
        </div>
      )}
    </div>
  );
}

// ─── Alerts Panel ─────────────────────────────────────────────────────────────
function AlertsPanel({ alertData }) {
  const [filter, setFilter] = useState("ALL");
  const [checked, setChecked] = useState({});

  const counts = { ALL: alertData.alerts.length };
  alertData.alerts.forEach(a => { counts[a.severity] = (counts[a.severity]||0)+1; });
  const visible = filter==="ALL" ? alertData.alerts : alertData.alerts.filter(a=>a.severity===filter);

  const toggleCheck = (i) => setChecked(p => ({ ...p, [i]: !p[i] }));
  const doneCount = Object.values(checked).filter(Boolean).length;
  const total = alertData.discharge_checklist.length;
  const pct = total ? Math.round((doneCount/total)*100) : 0;

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:"1rem" }}>

      {/* severity filter */}
      <div className="d-sev-filters">
        {["ALL","CRITICAL","WARNING","INFO"].map(s => {
          const cfg = s==="ALL" ? { color:"#7a8aaa" } : SEV[s];
          const active = filter===s;
          return (
            <button key={s} className="d-sev-pill"
              style={{ borderColor: active ? cfg.color : "rgba(255,255,255,.08)",
                       color: active ? cfg.color : "var(--mid)",
                       background: active ? `${cfg.color}15` : "transparent" }}
              onClick={() => setFilter(s)}>
              {s==="ALL" ? "🔍" : SEV[s]?.icon} {s}
              <span style={{ fontFamily:"var(--mono)", fontSize:10 }}>({counts[s]||0})</span>
            </button>
          );
        })}
      </div>

      {/* alert list */}
      <div className="d-sec">
        <div className="d-sec-hdr">
          <div className="d-sec-title">🔔 Clinical Alerts</div>
          <span style={{ fontSize:11, color:"var(--muted)" }}>{visible.length} shown</span>
        </div>
        <div className="d-sec-body" style={{ padding:".6rem" }}>
          {visible.map((a,i) => <AlertCard key={i} alert={a} />)}
        </div>
      </div>

      {/* discharge checklist */}
      <div className="d-sec">
        <div className="d-sec-hdr">
          <div className="d-sec-title">📋 Discharge Checklist</div>
          <span style={{ fontFamily:"var(--mono)", fontSize:11, color:"var(--teal)" }}>
            {doneCount}/{total}
          </span>
        </div>
        <div className="d-sec-body">
          {/* progress bar */}
          <div className="d-check-progress" style={{ marginBottom:".8rem" }}>
            <div className="d-check-bar-wrap">
              <div className="d-check-bar" style={{ width:`${pct}%` }} />
            </div>
            <span className="d-check-pct">{pct}%</span>
          </div>
          <div className="d-checklist">
            {alertData.discharge_checklist.map((item, i) => (
              <div key={i} className={`d-check ${checked[i]?"done":""}`}
                   onClick={() => toggleCheck(i)}>
                <div className="d-check-box">
                  {checked[i] && <span className="d-check-tick">✓</span>}
                </div>
                <span className="d-check-text">{item.replace(/^✓\s*/,"")}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Explainability Panel ─────────────────────────────────────────────────────
function ExplainPanel({ expData }) {
  const [view, setView] = useState("risk");
  const factors  = view==="risk" ? expData.top_risk_factors : expData.top_protective;
  const barColor = view==="risk" ? "#ef4444" : "#10b981";
  const maxAbs   = Math.max(...factors.map(f=>Math.abs(f.contribution)), 0.001);

  // pie chart: category breakdown of alerts by contribution
  const chartData = Object.entries(expData.feature_scores)
    .slice(0,12)
    .map(([name,val]) => ({
      name: name.length>20 ? name.slice(0,20)+"…" : name,
      value: Math.abs(val), raw: val,
    }));

  const CHART_COLORS = ["#ef4444","#f59e0b","#3b82f6","#10b981","#8b5cf6",
    "#ec4899","#06b6d4","#84cc16","#f97316","#a78bfa","#34d399","#fb923c"];

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:"1rem" }}>

      {/* narrative */}
      <div className="d-sec">
        <div className="d-sec-hdr">
          <div className="d-sec-title">💬 AI Narrative</div>
        </div>
        <div className="d-sec-body">
          <div className="d-narrative">{expData.narrative}</div>
        </div>
      </div>

      {/* factor bars */}
      <div className="d-sec">
        <div className="d-sec-hdr">
          <div className="d-sec-title">📊 Feature Contributions</div>
          <div className="d-factor-toggle">
            {[["risk","🔴 Risk"],["protective","🟢 Protective"]].map(([k,l]) => (
              <button key={k} className={`d-ftog ${view===k?"active":""}`}
                      onClick={() => setView(k)}>{l}</button>
            ))}
          </div>
        </div>
        <div className="d-sec-body">
          {factors.length===0
            ? <div style={{ color:"var(--muted)", fontSize:12, textAlign:"center", padding:"1rem" }}>
                No {view} factors detected.
              </div>
            : factors.map((f,i) => {
                const w = Math.round((Math.abs(f.contribution)/maxAbs)*100);
                return (
                  <div className="d-factor" key={i}>
                    <div className="d-factor-rank">#{i+1}</div>
                    <div className="d-factor-label" title={f.label}>{f.label}</div>
                    <div className="d-factor-track">
                      <div className="d-factor-fill"
                           style={{ width:`${w}%`, background:barColor, opacity:.85 }} />
                    </div>
                    <div className="d-factor-val">{f.contribution.toFixed(4)}</div>
                  </div>
                );
              })}
        </div>
      </div>

      {/* full chart */}
      <div className="d-sec">
        <div className="d-sec-hdr">
          <div className="d-sec-title">🔬 Top 12 Feature Importance</div>
          <div style={{ display:"flex", gap:"1rem", fontSize:11, color:"var(--muted)" }}>
            <span><span style={{ color:"#ef4444" }}>■</span> Increases risk</span>
            <span><span style={{ color:"#10b981" }}>■</span> Decreases risk</span>
          </div>
        </div>
        <div className="d-sec-body">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart layout="vertical" data={chartData}
                      margin={{ left:4, right:24, top:4, bottom:4 }}>
              <XAxis type="number" tick={{ fill:"#3a4a65", fontSize:10 }}
                     axisLine={false} tickLine={false} />
              <YAxis dataKey="name" type="category" width={140}
                     tick={{ fill:"#7a8aaa", fontSize:10 }}
                     axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ background:"#101828", border:"1px solid rgba(255,255,255,.07)",
                  borderRadius:8, fontSize:11 }}
                cursor={{ fill:"rgba(255,255,255,.03)" }}
                formatter={(v,n,p) => [p.payload.raw.toFixed(5), "contribution"]}
              />
              <Bar dataKey="value" radius={[0,4,4,0]}>
                {chartData.map((d,i) => (
                  <Cell key={i} fill={d.raw>=0 ? "#ef4444" : "#10b981"} opacity={0.8} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

// ─── Main Export ──────────────────────────────────────────────────────────────
export default function AgentsDashboard({ onBack }) {
  const [form, setForm]     = useState(DEFAULTS);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]   = useState(null);
  const [tab, setTab]       = useState("alerts");
  const [openStep, setOpenStep] = useState(1);

  const onChange = useCallback(e => {
    const { name, value } = e.target;
    setForm(p => ({ ...p, [name]: value }));
  }, []);

  const toggleStep = (n) => setOpenStep(o => o===n ? null : n);

  const onRun = useCallback(async () => {
    setLoading(true); setError(null); setResult(null);
    try {
      const body = {
        ...form,
        time_in_hospital:         Number(form.time_in_hospital),
        num_lab_procedures:       Number(form.num_lab_procedures),
        num_procedures:           Number(form.num_procedures),
        num_medications:          Number(form.num_medications),
        num_diagnoses:            Number(form.num_diagnoses),
        number_outpatient:        Number(form.number_outpatient),
        number_emergency:         Number(form.number_emergency),
        number_inpatient:         Number(form.number_inpatient),
        admission_type_id:        Number(form.admission_type_id),
        discharge_disposition_id: Number(form.discharge_disposition_id),
      };
      const r = await fetch(`${API}/analyse`, {
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify(body),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.detail || "Analysis failed");
      setResult(data);
      setTab("alerts");
    } catch(e) { setError(e.message); }
    finally { setLoading(false); }
  }, [form]);

  const critCount = result ? result.alerts.alerts.filter(a=>a.severity==="CRITICAL").length : 0;
  const warnCount = result ? result.alerts.alerts.filter(a=>a.severity==="WARNING").length  : 0;

  return (
    <>
      <style>{CSS}</style>
      <div className="d-shell">

        {/* ── topbar ── */}
        <header className="d-top">
          <div className="d-logo">
            <div className="d-logo-icon">🤖</div>
            <div>
              <div className="d-logo-text">Clinical <span>Agents</span></div>
              <div className="d-logo-sub">ALERT · EXPLAINABILITY · TRIAGE</div>
            </div>
          </div>
          <button className="d-back" onClick={onBack}>← Back to Predictor</button>
        </header>

        <div className="d-layout">

          {/* ── LEFT: patient form ── */}
          <aside className="d-left">
            <div className="d-form-hdr">
              <div className="d-form-title">Patient Information</div>
              <div className="d-form-sub">Complete each section then run the agents analysis</div>
            </div>

            <div className="d-steps">

              <Step num={1} icon="👤" label="Demographics" open={openStep===1} onToggle={()=>toggleStep(1)}>
                <Fld label="Age Bracket" name="age" value={form.age} onChange={onChange}
                     opts={AGE_OPTS.map(v=>[v,v])} />
                <div className="d-g2">
                  <Fld label="Race" name="race" value={form.race} onChange={onChange}
                       opts={[["Caucasian"],["AfricanAmerican"],["Hispanic"],["Asian"],["Other"]]} />
                  <Fld label="Gender" name="gender" value={form.gender} onChange={onChange}
                       opts={[["Male"],["Female"]]} />
                </div>
              </Step>

              <Step num={2} icon="🏥" label="Admission & Discharge" open={openStep===2} onToggle={()=>toggleStep(2)}>
                <div className="d-g2">
                  <Fld label="Admission Type" name="admission_type_id"
                       value={form.admission_type_id} onChange={onChange}
                       opts={[["1","🚨 Emergency"],["2","⚡ Urgent"],["3","📋 Elective"],["7","🚑 Trauma"]]} />
                  <Fld label="# Diagnoses" tip="(1–16)" name="num_diagnoses"
                       value={form.num_diagnoses} onChange={onChange} min={1} max={16} range />
                </div>
                <Fld label="Discharge Destination" name="discharge_disposition_id"
                     value={form.discharge_disposition_id} onChange={onChange}
                     opts={[["1","🏠 Home / Self Care"],["3","🏨 Skilled Nursing Facility"],
                            ["5","🏋 Inpatient Rehab"],["6","🏡 Home Health Care"],
                            ["11","💔 Expired"],["22","🔄 Rehab Facility"]]} />
              </Step>

              <Step num={3} icon="📊" label="Encounter Details" open={openStep===3} onToggle={()=>toggleStep(3)}>
                <div className="d-g2">
                  <Fld label="Days in Hospital" tip="(1–14)" name="time_in_hospital"
                       value={form.time_in_hospital} onChange={onChange} min={1} max={14} range />
                  <Fld label="Lab Procedures" tip="(0–132)" name="num_lab_procedures"
                       value={form.num_lab_procedures} onChange={onChange} min={0} max={132} range />
                  <Fld label="Procedures" tip="(0–6)" name="num_procedures"
                       value={form.num_procedures} onChange={onChange} min={0} max={6} range />
                  <Fld label="Medications" tip="(0–81)" name="num_medications"
                       value={form.num_medications} onChange={onChange} min={0} max={81} range />
                  <Fld label="Outpatient Visits" name="number_outpatient"
                       value={form.number_outpatient} onChange={onChange} min={0} max={20} range />
                  <Fld label="Emergency Visits" name="number_emergency"
                       value={form.number_emergency} onChange={onChange} min={0} max={10} range />
                  <Fld label="Prior Inpatient" name="number_inpatient"
                       value={form.number_inpatient} onChange={onChange} min={0} max={10} range />
                </div>
              </Step>

              <Step num={4} icon="🩸" label="Lab Results" open={openStep===4} onToggle={()=>toggleStep(4)}>
                <div className="d-g2">
                  <Fld label="A1C Result" name="A1Cresult" value={form.A1Cresult} onChange={onChange}
                       opts={[["None","⚪ Not Tested"],[">7","🟡 High (>7%)"],[">8","🔴 Very High (>8%)"],["Norm","🟢 Normal"]]} />
                  <Fld label="Glucose Serum" name="max_glu_serum" value={form.max_glu_serum} onChange={onChange}
                       opts={[["None","⚪ Not Tested"],[">200","🟡 High (>200)"],[">300","🔴 Very High (>300)"],["Norm","🟢 Normal"]]} />
                </div>
              </Step>

              <Step num={5} icon="💊" label="Diagnoses & Medications" open={openStep===5} onToggle={()=>toggleStep(5)}>
                <div className="d-g3">
                  <Fld label="Primary Dx" tip="ICD-9" name="diag_1" type="text" value={form.diag_1} onChange={onChange} />
                  <Fld label="Secondary Dx" name="diag_2" type="text" value={form.diag_2} onChange={onChange} />
                  <Fld label="Tertiary Dx"  name="diag_3" type="text" value={form.diag_3} onChange={onChange} />
                </div>
                <div className="d-g3" style={{ marginTop:".3rem" }}>
                  <Fld label="Insulin" name="insulin" value={form.insulin} onChange={onChange}
                       opts={[["No","No"],["Steady","Steady"],["Up","↑ Up"],["Down","↓ Down"]]} />
                  <Fld label="Med Change" name="change" value={form.change} onChange={onChange}
                       opts={[["No","No Change"],["Ch","Changed"]]} />
                  <Fld label="Diabetes Med" name="diabetesMed" value={form.diabetesMed} onChange={onChange}
                       opts={[["Yes","Yes"],["No","No"]]} />
                </div>
              </Step>

            </div>

            {error && (
              <div style={{ margin:"0 .6rem .6rem" }}>
                <div className="d-error">⚠ {error}</div>
              </div>
            )}

            <div className="d-run-wrap">
              <button className="d-run" onClick={onRun} disabled={loading}>
                {loading ? <><span className="d-spin" /> Running Agents…</> : <>🤖 Run Agents Analysis</>}
              </button>
            </div>
          </aside>

          {/* ── RIGHT: results ── */}
          <div className="d-right">
            {!result ? (
              <div className="d-empty">
                <div className="d-empty-ring">🤖</div>
                <div className="d-empty-h">Two Agents, One Click</div>
                <div className="d-empty-p">
                  Fill in the patient form on the left and click
                  <strong> Run Agents Analysis</strong> to activate both agents simultaneously.
                </div>
                <div className="d-empty-steps">
                  <div className="d-empty-step">🔔 Clinical Alert Agent</div>
                  <div className="d-empty-step">🧠 Explainability Agent</div>
                  <div className="d-empty-step">📋 Discharge Checklist</div>
                  <div className="d-empty-step">📊 Feature Importance</div>
                </div>
              </div>
            ) : (
              <div className="d-right-inner">

                {/* hero */}
                <RiskHero alerts={result.alerts} />

                {/* summary */}
                <SummaryRow result={result} />

                {/* tabs */}
                <div className="d-tabs d-anim d-a2">
                  <button className={`d-tab ${tab==="alerts"?"active":""}`} onClick={()=>setTab("alerts")}>
                    🔔 Clinical Alerts
                    {critCount > 0 && (
                      <span className="d-tab-badge" style={{ background:"rgba(239,68,68,.15)", color:"#ef4444" }}>
                        {critCount} critical
                      </span>
                    )}
                    {critCount===0 && warnCount>0 && (
                      <span className="d-tab-badge" style={{ background:"rgba(245,158,11,.15)", color:"#f59e0b" }}>
                        {warnCount} warnings
                      </span>
                    )}
                  </button>
                  <button className={`d-tab ${tab==="explain"?"active":""}`} onClick={()=>setTab("explain")}>
                    🧠 Explainability
                    <span className="d-tab-badge" style={{ background:"rgba(139,92,246,.15)", color:"#8b5cf6" }}>
                      {result.explanation.top_risk_factors.length} drivers
                    </span>
                  </button>
                </div>

                {/* panel */}
                <div className="d-anim d-a3">
                  {tab==="alerts"
                    ? <AlertsPanel alertData={result.alerts} />
                    : <ExplainPanel expData={result.explanation} />}
                </div>

              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
