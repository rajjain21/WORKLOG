from datetime import date, timedelta
from decimal import Decimal
from typing import Any, Dict, List

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.attendance import Attendance, LeaveRequest
from app.models.enums import (
    AttendanceStatus,
    LeaveStatus,
    ProjectStatus,
    TaskStatus,
    UserRole,
    WorklogStatus,
)
from app.models.project import Project, ProjectMember
from app.models.system import AuditLog
from app.models.task import Task
from app.models.user import User
from app.models.worklog import Worklog, WorklogReview
from app.services.permissions import get_supervisor_intern_ids, get_user_project_ids

router = APIRouter(prefix="/analytics", tags=["Analytics"])


def _calc_attendance_pct(records: List[Attendance]) -> float:
    if not records:
        return 0.0
    effective = sum(
        1.0 if r.status == AttendanceStatus.PRESENT.value else (0.5 if r.status == AttendanceStatus.HALF_DAY.value else 0.0)
        for r in records
    )
    return round((effective / len(records)) * 100, 1)


@router.get("/dashboard")
def get_dashboard_analytics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    today = date.today()
    week_start = today - timedelta(days=6)

    if current_user.role == UserRole.ADMIN.value:
        total_interns = (
            db.scalar(
                select(func.count(User.id)).where(User.role == UserRole.INTERN.value)
            )
            or 0
        )
        active_supervisors = (
            db.scalar(
                select(func.count(User.id)).where(
                    User.role == UserRole.SUPERVISOR.value, User.is_active.is_(True)
                )
            )
            or 0
        )
        active_projects = (
            db.scalar(
                select(func.count(Project.id)).where(Project.status == ProjectStatus.ACTIVE.value)
            )
            or 0
        )
        total_tasks = db.scalar(select(func.count(Task.id))) or 0
        completed_tasks = (
            db.scalar(
                select(func.count(Task.id)).where(Task.status == TaskStatus.COMPLETED.value)
            )
            or 0
        )
        pending_worklogs = (
            db.scalar(
                select(func.count(Worklog.id)).where(
                    Worklog.status == WorklogStatus.SUBMITTED.value
                )
            )
            or 0
        )
        pending_leaves = (
            db.scalar(
                select(func.count(LeaveRequest.id)).where(
                    LeaveRequest.status == LeaveStatus.PENDING.value
                )
            )
            or 0
        )

        attendance_rows = db.scalars(
            select(Attendance).where(Attendance.attendance_date >= today - timedelta(days=30))
        ).all()
        attendance_pct = _calc_attendance_pct(attendance_rows)
        attendance_breakdown = {
            "present": sum(1 for r in attendance_rows if r.status == AttendanceStatus.PRESENT.value),
            "half_day": sum(1 for r in attendance_rows if r.status == AttendanceStatus.HALF_DAY.value),
            "absent": sum(1 for r in attendance_rows if r.status == AttendanceStatus.ABSENT.value),
            "leave": sum(1 for r in attendance_rows if r.status == AttendanceStatus.LEAVE.value),
        }

        projects = db.scalars(select(Project).order_by(Project.created_at.desc()).limit(6)).all()
        project_progress = []
        for p in projects:
            p_total = db.scalar(select(func.count(Task.id)).where(Task.project_id == p.id)) or 0
            p_done = (
                db.scalar(
                    select(func.count(Task.id)).where(
                        Task.project_id == p.id, Task.status == TaskStatus.COMPLETED.value
                    )
                )
                or 0
            )
            project_progress.append(
                {
                    "id": str(p.id),
                    "name": p.name,
                    "status": p.status,
                    "total_tasks": p_total,
                    "completed_tasks": p_done,
                    "progress": round((p_done / p_total) * 100, 1) if p_total else 0.0,
                }
            )

        interns = db.scalars(
            select(User).where(User.role == UserRole.INTERN.value, User.is_active.is_(True)).limit(8)
        ).all()
        intern_activity = []
        for intern in interns:
            hours = (
                db.scalar(
                    select(func.coalesce(func.sum(Worklog.hours_spent), 0)).where(
                        Worklog.user_id == intern.id,
                        Worklog.status == WorklogStatus.APPROVED.value,
                    )
                )
                or 0
            )
            logs_count = (
                db.scalar(select(func.count(Worklog.id)).where(Worklog.user_id == intern.id)) or 0
            )
            intern_activity.append(
                {
                    "id": str(intern.id),
                    "name": intern.full_name,
                    "department": intern.department or "General",
                    "approved_hours": float(Decimal(str(hours))),
                    "total_worklogs": logs_count,
                }
            )

        recent_audits = db.scalars(
            select(AuditLog)
            .options(joinedload(AuditLog.actor))
            .order_by(AuditLog.created_at.desc())
            .limit(8)
        ).all()
        recent_activities = [
            {
                "id": str(a.id),
                "action": a.action,
                "entity_type": a.entity_type,
                "actor_name": a.actor.full_name if a.actor else "System",
                "created_at": a.created_at.isoformat(),
            }
            for a in recent_audits
        ]

        return {
            "role": "admin",
            "stats": {
                "total_interns": total_interns,
                "active_supervisors": active_supervisors,
                "active_projects": active_projects,
                "total_tasks": total_tasks,
                "completed_tasks": completed_tasks,
                "pending_worklogs": pending_worklogs,
                "pending_leaves": pending_leaves,
                "attendance_percentage": attendance_pct,
            },
            "attendance_breakdown": attendance_breakdown,
            "project_progress": project_progress,
            "intern_activity": intern_activity,
            "recent_activities": recent_activities,
        }

    if current_user.role == UserRole.SUPERVISOR.value:
        intern_ids = get_supervisor_intern_ids(db, current_user.id)
        project_ids = get_user_project_ids(db, current_user.id)

        assigned_interns = len(intern_ids)
        assigned_projects = len(project_ids)

        if intern_ids:
            total_tasks = (
                db.scalar(
                    select(func.count(Task.id)).where(Task.assigned_to.in_(intern_ids))
                )
                or 0
            )
            overdue_tasks = (
                db.scalar(
                    select(func.count(Task.id)).where(
                        Task.assigned_to.in_(intern_ids),
                        Task.due_date.is_not(None),
                        Task.due_date < today,
                        Task.status != TaskStatus.COMPLETED.value,
                    )
                )
                or 0
            )
            pending_reviews = (
                db.scalar(
                    select(func.count(Worklog.id)).where(
                        Worklog.user_id.in_(intern_ids),
                        Worklog.status == WorklogStatus.SUBMITTED.value,
                    )
                )
                or 0
            )
            recent_reports_rows = (
                db.scalars(
                    select(Worklog)
                    .options(joinedload(Worklog.user), joinedload(Worklog.project))
                    .where(Worklog.user_id.in_(intern_ids))
                    .order_by(Worklog.work_date.desc(), Worklog.created_at.desc())
                    .limit(6)
                )
                .unique()
                .all()
            )
            att_rows = db.scalars(
                select(Attendance).where(
                    Attendance.user_id.in_(intern_ids),
                    Attendance.attendance_date >= today - timedelta(days=30),
                )
            ).all()

            interns = db.scalars(select(User).where(User.id.in_(intern_ids))).all()
            intern_progress = []
            for intern in interns:
                t_all = (
                    db.scalar(select(func.count(Task.id)).where(Task.assigned_to == intern.id)) or 0
                )
                t_done = (
                    db.scalar(
                        select(func.count(Task.id)).where(
                            Task.assigned_to == intern.id,
                            Task.status == TaskStatus.COMPLETED.value,
                        )
                    )
                    or 0
                )
                hrs = (
                    db.scalar(
                        select(func.coalesce(func.sum(Worklog.hours_spent), 0)).where(
                            Worklog.user_id == intern.id,
                            Worklog.status == WorklogStatus.APPROVED.value,
                        )
                    )
                    or 0
                )
                intern_progress.append(
                    {
                        "id": str(intern.id),
                        "name": intern.full_name,
                        "total_tasks": t_all,
                        "completed_tasks": t_done,
                        "approved_hours": float(Decimal(str(hrs))),
                    }
                )
        else:
            total_tasks = 0
            overdue_tasks = 0
            pending_reviews = 0
            recent_reports_rows = []
            att_rows = []
            intern_progress = []

        return {
            "role": "supervisor",
            "stats": {
                "assigned_interns": assigned_interns,
                "assigned_projects": assigned_projects,
                "total_tasks": total_tasks,
                "overdue_tasks": overdue_tasks,
                "pending_reviews": pending_reviews,
                "attendance_percentage": _calc_attendance_pct(att_rows),
            },
            "recent_reports": [
                {
                    "id": str(w.id),
                    "intern_name": w.user.full_name if w.user else "Intern",
                    "project_name": w.project.name if w.project else "Project",
                    "work_date": w.work_date.isoformat(),
                    "hours_spent": float(w.hours_spent),
                    "status": w.status,
                }
                for w in recent_reports_rows
            ],
            "intern_progress": intern_progress,
        }

    # Intern dashboard
    assigned_tasks = (
        db.scalar(select(func.count(Task.id)).where(Task.assigned_to == current_user.id)) or 0
    )
    completed_tasks = (
        db.scalar(
            select(func.count(Task.id)).where(
                Task.assigned_to == current_user.id,
                Task.status == TaskStatus.COMPLETED.value,
            )
        )
        or 0
    )
    pending_tasks = assigned_tasks - completed_tasks
    todays_worklogs = (
        db.scalar(
            select(func.count(Worklog.id)).where(
                Worklog.user_id == current_user.id, Worklog.work_date == today
            )
        )
        or 0
    )
    pending_review_count = (
        db.scalar(
            select(func.count(Worklog.id)).where(
                Worklog.user_id == current_user.id,
                Worklog.status == WorklogStatus.SUBMITTED.value,
            )
        )
        or 0
    )
    logged_hours = (
        db.scalar(
            select(func.coalesce(func.sum(Worklog.hours_spent), 0)).where(
                Worklog.user_id == current_user.id
            )
        )
        or 0
    )
    att_rows = db.scalars(select(Attendance).where(Attendance.user_id == current_user.id)).all()
    attendance_pct = _calc_attendance_pct(att_rows)

    recent_reviews = (
        db.scalars(
            select(WorklogReview)
            .join(Worklog, Worklog.id == WorklogReview.worklog_id)
            .options(joinedload(WorklogReview.reviewer))
            .where(Worklog.user_id == current_user.id)
            .order_by(WorklogReview.created_at.desc())
            .limit(5)
        )
        .unique()
        .all()
    )
    upcoming_tasks = db.scalars(
        select(Task)
        .options(joinedload(Task.project))
        .where(
            Task.assigned_to == current_user.id,
            Task.status != TaskStatus.COMPLETED.value,
            Task.due_date.is_not(None),
        )
        .order_by(Task.due_date.asc())
        .limit(5)
    ).all()

    weekly_logs = db.scalars(
        select(Worklog).where(
            Worklog.user_id == current_user.id, Worklog.work_date >= week_start
        )
    ).all()
    daily_hours_map: Dict[str, float] = {}
    for offset in range(7):
        d = week_start + timedelta(days=offset)
        daily_hours_map[d.isoformat()] = 0.0
    for w in weekly_logs:
        key = w.work_date.isoformat()
        if key in daily_hours_map:
            daily_hours_map[key] += float(w.hours_spent)

    return {
        "role": "intern",
        "stats": {
            "assigned_tasks": assigned_tasks,
            "completed_tasks": completed_tasks,
            "pending_tasks": pending_tasks,
            "todays_worklogs": todays_worklogs,
            "pending_review_count": pending_review_count,
            "logged_hours": float(Decimal(str(logged_hours))),
            "attendance_percentage": attendance_pct,
        },
        "weekly_hours": [
            {"date": d, "hours": hrs} for d, hrs in daily_hours_map.items()
        ],
        "recent_feedback": [
            {
                "id": str(r.id),
                "worklog_id": str(r.worklog_id),
                "action": r.action,
                "comment": r.comment,
                "reviewer_name": r.reviewer.full_name if r.reviewer else "Supervisor",
                "created_at": r.created_at.isoformat(),
            }
            for r in recent_reviews
        ],
        "upcoming_deadlines": [
            {
                "id": str(t.id),
                "title": t.title,
                "project_name": t.project.name if t.project else "Project",
                "due_date": t.due_date.isoformat() if t.due_date else None,
                "priority": t.priority,
                "status": t.status,
            }
            for t in upcoming_tasks
        ],
    }
