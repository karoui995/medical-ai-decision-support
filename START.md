# 🏥 Medical AI — Commandes pour lancer le projet

## ✅ Prérequis
- Python 3.11+
- Node.js 20+

---

## 🚀 Lancer le projet (3 terminaux)

### Terminal 1 — Backend API (FastAPI)
```bash
cd medical-ai/code
python -m uvicorn app:app --host 0.0.0.0 --port 8000 --reload
```
➜ API disponible sur : http://localhost:8000  
➜ Documentation Swagger : http://localhost:8000/docs

---

### Terminal 2 — Frontend (React / Vite)
```bash
cd medical-ai/frontend
npm start
```
➜ Dashboard disponible sur : http://localhost:3000

---

### Terminal 3 — MLflow (suivi des expériences)
```bash
cd medical-ai
python -m mlflow ui --host 0.0.0.0 --port 5001 --backend-store-uri ./mlruns
```
➜ MLflow UI disponible sur : http://localhost:5001

---

## 🔁 Pipeline ML (à faire une seule fois)

### 1. Prétraitement des données
```bash
cd medical-ai
python data_preprocessing.py
```

### 2. Entraînement des modèles
```bash
cd medical-ai/code
python train.py
```

### 3. Évaluation des modèles
```bash
cd medical-ai/code
python evaluate.py
```

---

## 📦 Installation des dépendances

### Python
```bash
cd medical-ai
python -m pip install -r requirements.txt
```

### Node.js (frontend)
```bash
cd medical-ai/frontend
npm install
```

---

## 🌐 Récapitulatif des URLs

| Service         | URL                          |
|-----------------|------------------------------|
| Dashboard React | http://localhost:3000         |
| API FastAPI     | http://localhost:8000         |
| Swagger Docs    | http://localhost:8000/docs    |
| MLflow UI       | http://localhost:5001         |

---

## 🗂️ Structure des fichiers importants

```
medical-ai/
├── code/
│   ├── train.py              ← Entraînement des modèles
│   ├── evaluate.py           ← Évaluation
│   ├── app.py                ← API FastAPI
│   ├── explainability_agent.py  ← Agent Explicabilité
│   └── clinical_alert_agent.py  ← Agent Alertes Cliniques
├── frontend/
│   └── src/
│       ├── App.jsx           ← Dashboard principal
│       └── AgentsDashboard.jsx ← Dashboard des agents
├── data/processed/           ← Données prétraitées
├── models/                   ← Modèles sauvegardés
├── reports/                  ← Graphiques EDA & évaluation
├── data_preprocessing.py     ← Pipeline de prétraitement
└── START.md                  ← Ce fichier
```
