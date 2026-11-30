# SpendWise – Track Smarter. Spend Better. Save More.

Full-stack personal finance, budgeting, analytics, and savings-goal management application built with **React + TypeScript**, **FastAPI**, **PostgreSQL**, and **Docker Compose**.

---

## Features

### Phase 1 – Core Finance & Infrastructure
- **JWT Authentication**: Registration, login, bcrypt password hashing, `/auth/me`, and optional one-click seeded demo account.
- **Interactive Dashboard**: Lifetime balance, period income/expenses/net savings, savings rate, 6-month trend chart, category donut chart, budget progress, and recent transactions — all computed live from PostgreSQL.
- **Transactions CRUD**: Create, edit, delete, search, filter by type/category/date range, sort by date/amount, and paginate.
- **Budgets**: Monthly overall and category-wise limits with live consumption percentage and status badges (`On track`, `Nearing limit` ≥ 80%, `Limit reached` = 100%, `Over budget` > 100%).
- **Dark / Light Theme**: Persistent system-aware theme toggle.
- **Dockerized Stack**: Multi-container `docker-compose.yml` with `db` (PostgreSQL 16), `backend` (FastAPI + Alembic + auto-seed), and `frontend` (Vite build served by Nginx with `/api` proxy).

### Phase 2 – Analytics, Goals, Insights, Notifications & Export
- **Analytics (`/analytics`)**: Period selector (`Month`, `3 Months`, `Year`, `Custom`), `6M`/`12M` trend switch, daily/weekly cashflow area chart, monthly net savings bar/line charts, expense & income category breakdowns, payment method shares, and top 5 largest expenses.
- **Savings Goals (`/goals`)**: Create/edit/delete goals, log or remove contributions, auto-calculated progress and completion state, target-date countdowns, and contribution history.
- **Smart Insights (`/insights`)**: Rule-based insights generated directly from user data (month-over-month spend deltas, category spikes, top-category share, savings rate coaching, budget risk, weekend vs weekday patterns, goal deadlines).
- **In-App Notifications**: Top-bar bell with unread count, deduplicated budget threshold alerts (`80%`, `100%`, `>100%`), goal-completion alerts, mark read / mark all read / dismiss.
- **CSV Export**: Filtered and sorted transaction export (`GET /api/v1/transactions/export`) with spreadsheet formula-injection protection.
- **Settings (`/settings`)**: Update full name, currency (`INR`, `USD`, `EUR`, `GBP`), notification toggles, and password.

---

## System Architecture

```mermaid
flowchart LR
  Browser["Browser (React + TS + Recharts)"] -->|"http://localhost:3000"| Nginx["Nginx Container (:80)"]
  Nginx -->|"/api/* reverse proxy"| FastAPI["FastAPI Container (:8000)"]
  Nginx -->|"SPA Static Files"| Browser
  FastAPI -->|"SQLAlchemy 2 + Alembic"| Postgres[("PostgreSQL 16")]
```

See [docs/architecture.md](docs/architecture.md) for sequence and ER diagrams.

---

## Run on Windows (PowerShell + Docker Compose)

1. Install and start **Docker Desktop** (with WSL 2 backend enabled).
2. Open PowerShell in the `spendwise` project folder:
   ```powershell
   Copy-Item .env.example .env
   notepad .env   # optional: update POSTGRES_PASSWORD and SECRET_KEY
   docker compose up --build -d
   docker compose ps
   ```
3. Open the application:
   - **Frontend App**: http://localhost:3000
   - **Swagger API Docs**: http://localhost:8000/docs
   - **Health Check**: http://localhost:8000/health
4. **Demo Login** (when `SEED_DEMO=true` in `.env`):
   - Click **Try the demo account** on the login page, or sign in with `demo@spendwise.app` / `Demo@12345`.

Useful Docker commands:
```powershell
docker compose logs -f backend   # view API logs, migrations, and seed output
docker compose down              # stop containers (keeps PostgreSQL volume)
docker compose down -v           # stop containers and wipe database volume
```

---

## Run Locally Without Docker (Windows PowerShell)

Ensure PostgreSQL 16 is running locally (or set `DATABASE_URL` in `backend/.env`).

### Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
$env:DATABASE_URL="postgresql+psycopg2://spendwise:spendwise@localhost:5432/spendwise"
$env:SECRET_KEY="replace-with-a-random-32-char-secret"
$env:SEED_DEMO="true"
$env:DEMO_PASSWORD="Demo@12345"
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload --port 8000
```

### Frontend (new PowerShell terminal)
```powershell
cd frontend
npm install
npm run dev
```
Open http://localhost:5173 (Vite proxies `/api` to `http://localhost:8000`).

---

## Running Tests (Windows PowerShell)

### Backend (`pytest`)
```powershell
cd backend
.\.venv\Scripts\Activate.ps1   # or ensure requirements-dev.txt is installed
python -m pytest -v tests
```

### Frontend (`tsc`, `vitest`, `vite build`)
```powershell
cd frontend
npm run typecheck
npm test
npm run build
```

---

## Cloud Deployment on Render

This repository includes a `render.yaml` Blueprint:
1. Push the repository to GitHub/GitLab.
2. In Render Dashboard, click **New + -> Blueprint** and select the repo.
3. Render provisions:
   - `spendwise-db` (Managed PostgreSQL)
   - `spendwise-api` (FastAPI Docker Web Service running Alembic migrations + seed on boot)
   - `spendwise-web` (Static React SPA with SPA rewrite `/* -> /index.html`)
4. After first deploy, verify `VITE_API_URL` on `spendwise-web` matches the exact `spendwise-api` URL and `CORS_ORIGINS` on `spendwise-api` matches the exact `spendwise-web` URL.
