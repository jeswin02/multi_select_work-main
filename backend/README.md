# RuleFlow Backend

FastAPI + SQLAlchemy + Alembic + PostgreSQL backend for RuleFlow.

## Prerequisites

- Python `3.12+`
- PostgreSQL running locally
- Poetry *(recommended, optional if using `.venv` directly)*

---

## Commands to Run Locally

### 1. Open the `backend` folder

```powershell
cd backend
```

### 2. Create and activate `.venv`, then install dependencies

**PowerShell (Windows):**

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
poetry install
```

**Bash (macOS / Linux):**

```bash
python3 -m venv .venv
source .venv/bin/activate
poetry install
```

*(If `poetry` is not installed globally, install it inside the activated `.venv` first with `pip install poetry`, then run `poetry install`.)*

### 3. Configure `.env`

If `.env` does not exist yet:

```powershell
Copy-Item .env.example .env
```

Check `backend/.env` and make sure `DATABASE_URL` matches your local PostgreSQL host, port, user, and password:

```env
DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5433/ruleflow
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4.1-mini
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
LOG_LEVEL=INFO
```

> **Note:** Default PostgreSQL installations often run on port `5432` instead of `5433`. Update the port in `backend/.env` if needed. `OPENAI_API_KEY` is optional (without it, AI rule drafting falls back to the offline demo drafter).

### 4. Create the PostgreSQL database (first time only)

```powershell
psql -U postgres -h localhost -p 5433 -c "CREATE DATABASE ruleflow;"
```

*(Replace `5433` with `5432` and `postgres` with your PostgreSQL username if different.)*

### 5. Run database migrations

```powershell
# With Poetry
poetry run alembic upgrade head

# Or inside activated .venv
alembic upgrade head
```

### 6. Start the backend server

```powershell
# With Poetry
poetry run uvicorn main:app --reload --port 8000

# Or inside activated .venv
uvicorn main:app --reload --port 8000
```

Verify in your browser:
- Health check: http://localhost:8000/api/health
- Swagger API docs: http://localhost:8000/docs

---

## Run Tests & Checks

```powershell
# Unit tests (uses in-memory store, no database required)
poetry run pytest

# Lint & formatting check
poetry run ruff check .
poetry run ruff format --check .

# Type check
poetry run mypy app tests main.py
```

*(If running inside an activated `.venv`, you can drop the `poetry run` prefix.)*

---

## API Routes

All routes are served under `/api`:

- `GET /api/health`
- `GET /api/meta`
- `GET /api/fields`, `POST /api/fields`, `DELETE /api/fields/{field_id}`
- `GET /api/rules`, `POST /api/rules`, `DELETE /api/rules/{rule_id}`
- `POST /api/validate`
- `GET /api/submissions`, `POST /api/submissions`, `POST /api/submissions/{id}/approve`, `POST /api/submissions/{id}/reject`
- `GET /api/approval-policies`, `POST /api/approval-policies`, `DELETE /api/approval-policies/{id}`
- `GET /api/approvers`, `PUT /api/approvers`
- `GET /api/ai/status`, `POST /api/ai/test`, `POST /api/ai/draft-rule`
