# Windows 11 Installation & Setup Guide

## 1. Prerequisites
- **OS**: Windows 11 (64-bit)
- **Python**: `3.11+` (tested on `3.12.6`) with `numpy`, `scipy`, `networkx`, `pandas`, `pyarrow`, `scikit-learn`, `pydantic`, `pytest`
- **Node.js**: `20+` (tested on `v22.12.0` / `npm 10.9.0`)

## 2. Backend Setup (Minimal Footprint)
Using `--system-site-packages` avoids duplicating heavy compiled scientific wheels (~21.4 MB venv footprint):

```powershell
python -m venv --system-site-packages backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

Dependencies installed into `backend\.venv`:
- `fastapi`
- `uvicorn[standard]`
- `python-multipart`
- `httpx`

## 3. Frontend Setup
```powershell
cd frontend
npm install
cd ..
```

## 4. Running Locally (Offline-Capable)
```powershell
.\scripts\dev.ps1
```
- Backend API & SQLite engine: `http://127.0.0.1:8000`
- Frontend application: `http://localhost:5173`

On first boot, FastAPI automatically creates `data/`, applies SQL migrations `001`–`003`, and seeds the initial research workspace (`data/null.db`).

## 5. Verification
```powershell
.\scripts\verify.ps1
```
