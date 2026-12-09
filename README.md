# Worklog

**Manage Work. Track Progress. Document Growth.**

Worklog is a full-stack Internship Operations & Documentation Platform built with **React, Vite, Tailwind CSS, FastAPI, SQLAlchemy 2.x, PostgreSQL, and ReportLab**. It unifies the entire internship lifecycle—from onboarding and project assignments to daily worklog submissions, supervisor reviews, attendance, leave management, and automated PDF internship diary generation.

---

## Problem Statement

Small and medium-sized organizations frequently manage internships using fragmented spreadsheets, chat apps, and manually compiled Word documents. Worklog replaces that ad-hoc workflow with a single, role-secured platform that preserves verifiable historical records and generates structured weekly, monthly, and final internship PDF reports directly from supervisor-approved worklogs.

---

## Key Features & User Roles

### Administrator
- Company-wide analytics dashboard backed by PostgreSQL queries
- Provision and manage Supervisor and Intern accounts (with account activation/deactivation)
- Create and manage historical Internship records and supervisor pairings
- Create projects, manage team members, and monitor project progress
- Company-wide attendance, leave, and report visibility

### Supervisor
- Dedicated dashboard for assigned interns, projects, overdue tasks, and pending reviews
- Create, assign, prioritize, and track tasks within assigned projects
- Review daily worklogs with attachment inspection, approve submissions, or request modifications with feedback
- Monitor intern attendance and approve/reject leave requests
- Generate intern-wise and project progress PDF reports

### Intern
- Personal dashboard with task status, 7-day logged hours chart, upcoming deadlines, and supervisor feedback
- Update task statuses and collaborate via task comments
- Create daily worklogs (save as draft, attach screenshots/documents, submit for review, revise returned worklogs with version snapshots)
- Mark daily attendance (prevents duplicate date entries) and view monthly attendance calendar
- Submit leave requests with optional attachments
- Generate and download Daily, Weekly, Monthly, Attendance, and Complete Internship Diary PDFs

---

## Technology Stack

- **Frontend:** React 18, Vite, JavaScript, Tailwind CSS v4, React Router DOM, Axios, TanStack Query, React Hook Form, Zod, Lucide React, Recharts
- **Backend:** Python, FastAPI, SQLAlchemy 2.x, Pydantic v2, Alembic, PostgreSQL, PyJWT, `pwdlib[argon2]`, ReportLab
- **Storage:** Cloudinary (optional) with automatic local filesystem fallback (`backend/uploads`)
- **Testing:** Pytest + HTTPX (backend), Vitest + React Testing Library (frontend)
- **Deployment:** Docker & Docker Compose, Vercel (`frontend/vercel.json`), Render-compatible FastAPI backend, Neon/Supabase PostgreSQL

---

## System Architecture

```mermaid
flowchart LR
    Browser["React + Vite SPA\n(In-Memory JWT + HttpOnly Cookie)"] -->|HTTPS / REST JSON| API["FastAPI Backend\n(/api/v1)"]
    API -->|SQLAlchemy 2.x| PG[("PostgreSQL\n16 Tables + Alembic")]
    API -->|ReportLab| PDF["PDF Generator\n(Daily/Weekly/Monthly/Diary)"]
    API -->|Upload Service| Storage["Cloudinary or Local Disk"]
```

---

## Database Schema Overview

```mermaid
erDiagram
    users ||--o{ internships : "intern / supervisor"
    users ||--o{ project_members : joins
    projects ||--o{ project_members : has
    projects ||--o{ tasks : contains
    users ||--o{ tasks : assigned_to
    tasks ||--o{ task_comments : has
    users ||--o{ worklogs : logs
    projects ||--o{ worklogs : tracks
    worklogs ||--o{ worklog_attachments : includes
    worklogs ||--o{ worklog_versions : snapshots
    worklogs ||--o{ worklog_reviews : receives
    users ||--o{ attendance : marks
    users ||--o{ leave_requests : submits
    users ||--o{ notifications : receives
    users ||--o{ generated_reports : generates
    users ||--o{ refresh_tokens : holds
    users ||--o{ audit_logs : triggers
```

---

## Folder Structure

```text
worklog/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── deps.py
│   │   │   └── routes/        # auth, users, internships, projects, tasks, worklogs, reviews, attendance, leave, analytics, reports, notifications
│   │   ├── core/              # config, security (Argon2 + PyJWT), sliding-window rate limiter
│   │   ├── db/                # Base, session, seed.py
│   │   ├── models/            # SQLAlchemy 2.x models & enums
│   │   ├── schemas/           # Pydantic v2 request/response models
│   │   ├── services/          # permissions, reports (ReportLab), storage, notifications, audit
│   │   └── main.py
│   ├── migrations/            # Alembic environment & initial schema migration
│   ├── tests/                 # Pytest + HTTPX integration tests
│   ├── Dockerfile
│   ├── alembic.ini
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/        # common/, dashboard/, layout/
│   │   ├── context/           # AuthContext
│   │   ├── pages/             # auth/, dashboards/, modules/, shared/
│   │   ├── routes/            # ProtectedRoute
│   │   ├── services/          # Axios instance with silent refresh
│   │   ├── test/              # Vitest + RTL tests
│   │   └── utils/             # Formatting & protected PDF downloader
│   ├── Dockerfile
│   ├── package.json
│   ├── vercel.json
│   └── vite.config.js
├── docs/
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

---

## Local Setup Instructions

### 1. Environment Configuration

Copy the environment templates:

```bash
cp backend/.env.example backend/.env
```

Key environment variables (`backend/.env`):
- `DATABASE_URL` — PostgreSQL connection string (`postgresql+psycopg://postgres@localhost:5432/worklog`)
- `TEST_DATABASE_URL` — PostgreSQL test database (`postgresql+psycopg://postgres@localhost:5432/worklog_test`)
- `SECRET_KEY` — Strong secret for signing JWT access tokens
- `CORS_ORIGINS` — Comma-separated allowed origins (e.g., `http://localhost:5173`)
- `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` — Initial administrator credentials
- `CLOUDINARY_*` — Optional; when omitted, uploads are stored locally in `backend/uploads/`

### 2. Backend Setup

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt

# Run Alembic database migrations
alembic upgrade head

# Seed initial admin and synthetic demo accounts
python -m app.db.seed

# Start FastAPI server
uvicorn app.main:app --reload --port 8000
```

Interactive OpenAPI / Swagger documentation is available at `http://localhost:8000/docs`.

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Demo Accounts (Synthetic Data)

When seeded via `python -m app.db.seed`, the following synthetic accounts are available (also accessible via quick-fill buttons on the login screen):

| Role | Email | Password |
| :--- | :--- | :--- |
| Administrator | `admin@worklog.io` | `Admin@Worklog123!` |
| Supervisor | `supervisor@worklog.io` | `Supervisor@123!` |
| Intern (Raj) | `raj@worklog.io` | `Intern@123!` |
| Intern (Ananya) | `ananya@worklog.io` | `Intern@123!` |

---

## Running Automated Tests

### Backend (Pytest + HTTPX)

Ensure PostgreSQL has the `worklog_test` database created, then run:

```bash
cd backend
pytest -v
```

### Frontend (Vitest + React Testing Library)

```bash
cd frontend
npm test
```

---

## API Endpoints (`/api/v1`)

- **Auth:** `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `PATCH /auth/me`, `POST /auth/change-password`
- **Users:** `POST /users`, `GET /users`, `GET /users/{id}`, `PATCH /users/{id}`, `PATCH /users/{id}/status`
- **Internships:** `POST /internships`, `GET /internships`, `GET /internships/{id}`, `PATCH /internships/{id}`
- **Projects:** `POST /projects`, `GET /projects`, `GET /projects/{id}`, `PATCH /projects/{id}`, `POST /projects/{id}/members`, `DELETE /projects/{id}/members/{user_id}`
- **Tasks:** `POST /tasks`, `GET /tasks`, `GET /tasks/{id}`, `PATCH /tasks/{id}`, `PATCH /tasks/{id}/status`, `POST /tasks/{id}/comments`
- **Worklogs & Reviews:** `POST /worklogs`, `GET /worklogs`, `GET /worklogs/{id}`, `PATCH /worklogs/{id}`, `POST /worklogs/{id}/submit`, `GET /worklogs/{id}/versions`, `POST /worklogs/{id}/attachments`, `GET /reviews/pending`, `POST /worklogs/{id}/reviews`, `GET /worklogs/{id}/reviews`
- **Attendance & Leave:** `POST /attendance`, `GET /attendance`, `GET /attendance/summary`, `POST /leave-requests`, `POST /leave-requests/{id}/attachment`, `GET /leave-requests`, `PATCH /leave-requests/{id}`
- **Analytics, Reports & Notifications:** `GET /analytics/dashboard`, `GET /reports`, `GET /reports/weekly`, `GET /reports/monthly`, `POST /reports/generate`, `GET /reports/{id}`, `GET /notifications`, `PATCH /notifications/{id}/read`, `POST /notifications/read-all`

---

## Deployment

### Docker Compose

```bash
docker compose up --build
```

- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8000`

### Vercel (Frontend) + Render (Backend) + Neon/Supabase (PostgreSQL)

1. Provision a PostgreSQL database on Neon or Supabase and copy the connection URI (`postgresql+psycopg://...`).
2. Deploy `backend/` as a Render Web Service (using `backend/Dockerfile` or start command `alembic upgrade head && python -m app.db.seed && uvicorn app.main:app --host 0.0.0.0 --port $PORT`). Set `COOKIE_SECURE=true`, `COOKIE_SAMESITE=none` (for cross-domain cookies), `SECRET_KEY`, and `CORS_ORIGINS` to your Vercel URL.
3. Deploy `frontend/` to Vercel (`frontend/vercel.json` handles SPA rewrites) with `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api/v1`.
