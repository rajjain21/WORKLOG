import uuid
from datetime import date, timedelta
from pathlib import Path
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.db.session import get_db
from app.models.enums import ReportType, UserRole
from app.models.project import Project
from app.models.system import GeneratedReport
from app.models.user import User
from app.schemas.system import GeneratedReportOut, ReportGenerateRequest
from app.services.audit import record_audit_log
from app.services.permissions import (
    assert_can_access_intern,
    assert_can_access_project,
    get_supervisor_intern_ids,
)
from app.services.reports import generate_pdf_report, get_approved_worklog_summary

router = APIRouter(prefix="/reports", tags=["Reports"])


def _serialize_report(r: GeneratedReport) -> GeneratedReportOut:
    return GeneratedReportOut(
        id=r.id,
        user_id=r.user_id,
        subject_user_id=r.subject_user_id,
        subject_user_name=r.subject_user.full_name if r.subject_user else None,
        project_id=r.project_id,
        report_type=r.report_type,
        period_start=r.period_start,
        period_end=r.period_end,
        file_url=r.file_url,
        file_name=r.file_name,
        generated_at=r.generated_at,
    )


def _resolve_target_intern(
    db: Session, current_user: User, intern_id: Optional[UUID]
) -> Optional[User]:
    if current_user.role == UserRole.INTERN.value:
        if intern_id and intern_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Interns can only generate reports for themselves",
            )
        return current_user

    if intern_id:
        assert_can_access_intern(db, current_user, intern_id)
        target = db.get(User, intern_id)
        if not target:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Intern not found")
        return target
    return None


@router.get("")
def list_generated_reports(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[GeneratedReportOut]:
    stmt = select(GeneratedReport).options(joinedload(GeneratedReport.subject_user))
    if current_user.role == UserRole.INTERN.value:
        stmt = stmt.where(
            (GeneratedReport.user_id == current_user.id)
            | (GeneratedReport.subject_user_id == current_user.id)
        )
    elif current_user.role == UserRole.SUPERVISOR.value:
        intern_ids = get_supervisor_intern_ids(db, current_user.id)
        if intern_ids:
            stmt = stmt.where(
                (GeneratedReport.user_id == current_user.id)
                | (GeneratedReport.subject_user_id.in_(intern_ids))
            )
        else:
            stmt = stmt.where(GeneratedReport.user_id == current_user.id)

    rows = db.scalars(stmt.order_by(GeneratedReport.generated_at.desc()).limit(50)).unique().all()
    return [_serialize_report(r) for r in rows]


@router.get("/weekly")
def get_weekly_summary(
    intern_id: Optional[UUID] = None,
    period_start: Optional[date] = None,
    period_end: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    end = period_end or date.today()
    start = period_start or (end - timedelta(days=6))
    target = _resolve_target_intern(db, current_user, intern_id)
    if current_user.role == UserRole.SUPERVISOR.value and not target:
        intern_ids = get_supervisor_intern_ids(db, current_user.id)
        # Aggregate across supervisor's interns if no single intern selected
        entries = []
        total_hours = 0.0
        for iid in intern_ids:
            sub = get_approved_worklog_summary(db, iid, start, end)
            entries.extend(sub["entries"])
            total_hours += sub["total_hours"]
        return {
            "period_start": start.isoformat(),
            "period_end": end.isoformat(),
            "total_entries": len(entries),
            "total_hours": round(total_hours, 2),
            "entries": entries,
        }

    summary = get_approved_worklog_summary(db, target.id if target else None, start, end)
    return {"period_start": start.isoformat(), "period_end": end.isoformat(), **summary}


@router.get("/monthly")
def get_monthly_summary(
    intern_id: Optional[UUID] = None,
    period_start: Optional[date] = None,
    period_end: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    end = period_end or date.today()
    start = period_start or end.replace(day=1)
    target = _resolve_target_intern(db, current_user, intern_id)
    if current_user.role == UserRole.SUPERVISOR.value and not target:
        intern_ids = get_supervisor_intern_ids(db, current_user.id)
        entries = []
        total_hours = 0.0
        for iid in intern_ids:
            sub = get_approved_worklog_summary(db, iid, start, end)
            entries.extend(sub["entries"])
            total_hours += sub["total_hours"]
        return {
            "period_start": start.isoformat(),
            "period_end": end.isoformat(),
            "total_entries": len(entries),
            "total_hours": round(total_hours, 2),
            "entries": entries,
        }

    summary = get_approved_worklog_summary(db, target.id if target else None, start, end)
    return {"period_start": start.isoformat(), "period_end": end.isoformat(), **summary}


@router.post("/generate", response_model=GeneratedReportOut, status_code=status.HTTP_201_CREATED)
def generate_report(
    payload: ReportGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> GeneratedReportOut:
    target_intern: Optional[User] = None
    target_project: Optional[Project] = None

    if payload.report_type == ReportType.PROJECT.value:
        if not payload.project_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="project_id is required for a project progress report",
            )
        target_project = assert_can_access_project(db, current_user, payload.project_id)
    else:
        target_intern = _resolve_target_intern(db, current_user, payload.intern_id)
        if current_user.role != UserRole.INTERN.value and not target_intern:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Please select an intern for this report",
            )

    end = payload.period_end or date.today()
    if payload.period_start:
        start = payload.period_start
    elif payload.report_type == ReportType.DAILY.value:
        start = end
    elif payload.report_type == ReportType.WEEKLY.value:
        start = end - timedelta(days=6)
    elif payload.report_type in (ReportType.MONTHLY.value, ReportType.ATTENDANCE.value):
        start = end.replace(day=1)
    else:
        start = end - timedelta(days=90)

    output_path, filename = generate_pdf_report(
        db=db,
        report_type=payload.report_type,
        requested_by=current_user,
        subject_intern=target_intern,
        project=target_project,
        period_start=start,
        period_end=end,
    )

    report_id = uuid.uuid4()
    report = GeneratedReport(
        id=report_id,
        user_id=current_user.id,
        subject_user_id=target_intern.id if target_intern else None,
        project_id=target_project.id if target_project else None,
        report_type=payload.report_type,
        period_start=start,
        period_end=end,
        file_url=f"/api/v1/reports/{report_id}",
        file_name=filename,
    )
    db.add(report)
    record_audit_log(
        db,
        current_user.id,
        "report.generated",
        "generated_report",
        report.id,
        {"report_type": payload.report_type},
    )
    db.commit()

    created = db.scalar(
        select(GeneratedReport)
        .options(joinedload(GeneratedReport.subject_user))
        .where(GeneratedReport.id == report.id)
    )
    return _serialize_report(created)


@router.get("/{report_id}")
def download_report(
    report_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = db.get(GeneratedReport, report_id)
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")

    if current_user.role == UserRole.INTERN.value:
        if report.user_id != current_user.id and report.subject_user_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    elif current_user.role == UserRole.SUPERVISOR.value:
        intern_ids = get_supervisor_intern_ids(db, current_user.id)
        if (
            report.user_id != current_user.id
            and report.subject_user_id not in intern_ids
        ):
            if report.project_id:
                assert_can_access_project(db, current_user, report.project_id)
            else:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    settings = get_settings()
    file_path = settings.reports_path / report.file_name
    if not file_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report PDF file missing")

    return FileResponse(
        path=str(file_path),
        media_type="application/pdf",
        filename=report.file_name,
    )
