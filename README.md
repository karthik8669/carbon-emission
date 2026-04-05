# CarbonShield AI Monorepo

## Services

- `frontend`: Next.js 14 + TypeScript + TailwindCSS + shadcn/ui starter
- `backend`: FastAPI API with routers for credits, marketplace, ai verification, and auth
- `contracts`: Hardhat Solidity project for carbon credit smart contracts
- `ai_engine`: Python scripts for anomaly detection experiments

## Run with Docker

```bash
docker compose up --build
```

- Frontend: `http://localhost:3000`
- Backend: `http://localhost:8000`
- Backend health: `http://localhost:8000/health`
- Postgres: `localhost:5432`

## Local setup (optional)

- Frontend:
  - `cd frontend && npm install && npm run dev`
- Backend:
  - `cd backend && pip install -r requirements.txt && uvicorn app.main:app --reload`
- Contracts:
  - `cd contracts && npm install && npm run compile`
- AI engine:
  - `cd ai_engine && pip install -r requirements.txt && python run_demo.py`
