import math
from datetime import date
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, pagination_params, require_roles
from app.db.session import get_db
from app.models.attendance import Attendance
from app.models.enums import AttendanceStatus, UserRole
from app.models.user import User
from app.schemas.attendance import AttendanceCreate, AttendanceOut, AttendanceSummaryOut
from app.schemas.common import PaginatedResponse
from app.services.audit import record_audit_log
from app.services.permissions import assert_can_access_intern, get_supervisor_intern_ids

router = APIRouter(prefix="/attendance", tags=["Attendance"])


def _serialize_attendance(record: Attendance) -> AttendanceOut:
    return AttendanceOut(
        id=record.id,
        user_id=record.user_id,
        user_name=record.user.full_name if record.user else None,
        attendance_date=record.attendance_date,
        status=record.status,
        check_in=record.check_in,
        check_out=record.check_out,
        notes=record.notes,
        created_at=record.created_at,
    )


@router.post("", response_model=AttendanceOut, status_code=status.HTTP_201_CREATED)
def mark_attendance(
    payload: AttendanceCreate,
    current_user: User = Depends(require_roles(UserRole.INTERN)),
    db: Session = Depends(get_db),
) -> AttendanceOut:
    existing = db.scalar(
        select(Attendance).where(
            Attendance.user_id == current_user.id,
            Attendance.attendance_date == payload.attendance_date,
        )
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Attendance for {payload.attendance_date.isoformat()} has already been marked",
        )

    record = Attendance(
        user_id=current_user.id,
        attendance_date=payload.attendance_date,
        status=payload.status,
        check_in=payload.check_in,
        check_out=payload.check_out,
        notes=payload.notes.strip() if payload.notes else None,
    )
    db.add(record)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Duplicate attendance record for this date",
        )

    record_audit_log(
        db,
        current_user.id,
        "attendance.marked",
        "attendance",
        record.id,
        {"date": payload.attendance_date.isoformat(), "status": payload.status},
    )
    db.commit()
    db.refresh(record)
    record.user = current_user
    return _serialize_attendance(record)


@router.get("", response_model=PaginatedResponse[AttendanceOut])
def list_attendance(
    user_id: Optional[UUID] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    status_filter: Optional[str] = None,
    page: int = 1,
    page_size: int = 31,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedResponse[AttendanceOut]:
    safe_page, safe_size = pagination_params(page, page_size)
    stmt = select(Attendance).options(joinedload(Attendance.user))

    if current_user.role == UserRole.INTERN.value:
        stmt = stmt.where(Attendance.user_id == current_user.id)
    elif current_user.role == UserRole.SUPERVISOR.value:
        intern_ids = get_supervisor_intern_ids(db, current_user.id)
        if not intern_ids:
            return PaginatedResponse(items=[], total=0, page=safe_page, page_size=safe_size, total_pages=1)
        stmt = stmt.where(Attendance.user_id.in_(intern_ids))

    if user_id:
        assert_can_access_intern(db, current_user, user_id)
        stmt = stmt.where(Attendance.user_id == user_id)
    if date_from:
        stmt = stmt.where(Attendance.attendance_date >= date_from)
    if date_to:
        stmt = stmt.where(Attendance.attendance_date <= date_to)
    if status_filter:
        stmt = stmt.where(Attendance.status == status_filter)

    count_stmt = select(func.count()).select_from(stmt.with_only_columns(Attendance.id).subquery())
    total = db.scalar(count_stmt) or 0
    rows = (
        db.scalars(
            stmt.order_by(Attendance.attendance_date.desc())
            .offset((safe_page - 1) * safe_size)
            .limit(safe_size)
        )
        .unique()
        .all()
    )

    return PaginatedResponse(
        items=[_serialize_attendance(r) for r in rows],
        total=total,
        page=safe_page,
        page_size=safe_size,
        total_pages=max(1, math.ceil(total / safe_size)),
    )


@router.get("/summary", response_model=AttendanceSummaryOut)
def attendance_summary(
    user_id: Optional[UUID] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AttendanceSummaryOut:
    stmt = select(Attendance)
    if current_user.role == UserRole.INTERN.value:
        stmt = stmt.where(Attendance.user_id == current_user.id)
    elif current_user.role == UserRole.SUPERVISOR.value:
        intern_ids = get_supervisor_intern_ids(db, current_user.id)
        if user_id:
            assert_can_access_intern(db, current_user, user_id)
            stmt = stmt.where(Attendance.user_id == user_id)
        elif intern_ids:
            stmt = stmt.where(Attendance.user_id.in_(intern_ids))
        else:
            return AttendanceSummaryOut(
                total_days=0,
                present_days=0,
                half_days=0,
                absent_days=0,
                leave_days=0,
                attendance_percentage=0.0,
            )
    elif user_id:
        stmt = stmt.where(Attendance.user_id == user_id)

    if date_from:
        stmt = stmt.where(Attendance.attendance_date >= date_from)
    if date_to:
        stmt = stmt.where(Attendance.attendance_date <= date_to)

    records = db.scalars(stmt).all()
    total_days = len(records)
    present_days = sum(1 for r in records if r.status == AttendanceStatus.PRESENT.value)
    half_days = sum(1 for r in records if r.status == AttendanceStatus.HALF_DAY.value)
    absent_days = sum(1 for r in records if r.status == AttendanceStatus.ABSENT.value)
    leave_days = sum(1 for r in records if r.status == AttendanceStatus.LEAVE.value)

    effective_present = present_days + 0.5 * half_days
    pct = round((effective_present / total_days) * 100, 1) if total_days > 0 else 0.0
    return AttendanceSummaryOut(
        total_days=total_days,
        present_days=present_days,
        half_days=half_days,
        absent_days=absent_days,
        leave_days=leave_days,
        attendance_percentage=pct,
    )
