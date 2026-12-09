# Worklog Architecture & Security Notes

## Authentication Flow
- **Access Tokens:** Short-lived JWTs (15 minutes by default) signed with HS256 (`PyJWT`), held in JavaScript module memory (`frontend/src/services/api.js`) rather than `localStorage`.
- **Refresh Tokens:** High-entropy opaque tokens stored as SHA-256 hashes in `refresh_tokens`, delivered to the browser exclusively via `HttpOnly` cookies (`worklog_refresh_token`), and rotated on every `/auth/refresh` call.
- **Password Hashing:** Argon2 via `pwdlib.PasswordHash.recommended()`.

## Authorization Boundaries
- All permission checks are enforced server-side in FastAPI dependencies and `app/services/permissions.py`.
- Interns can only access their own tasks, worklogs, attendance, leave requests, and reports.
- Supervisors can only access and review interns linked to them via `internships.supervisor_id` and projects they belong to.
- Approved worklogs are immutable (`PATCH /worklogs/{id}` rejects edits once `status == 'approved'`).
- PDF reports (`daily`, `weekly`, `monthly`, `diary`, `project`) strictly query `Worklog.status == 'approved'` so unverified drafts or rejected logs never appear as verified activity.
