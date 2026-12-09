import math
from datetime import date
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, pagination_params, require_roles
from app.db.session import get_db
from app.models.attendance import LeaveRequest
from app.models.enums import LeaveStatus, UserRole
from app.models.user import User
from app.schemas.attendance import LeaveRequestCreate, LeaveRequestOut, LeaveRequestReview
from app.schemas.common import PaginatedResponse
from app.services.audit import record_audit_log
from app.services.notifications import create_notification
from app.services.permissions import (
    get_intern_supervisor_ids,
    get_supervisor_intern_ids,
)
from app.services.storage import save_uploaded_file

router = APIRouter(prefix="/leave-requests", tags=["Leave Requests"])


def _serialize_leave(lr: LeaveRequest) -> LeaveRequestOut:
    return LeaveRequestOut(
        id=lr.id,
        user_id=lr.user_id,
        user_name=lr.user.full_name if lr.user else None,
        start_date=lr.start_date,
        end_date=lr.end_date,
        reason=lr.reason,
        attachment_url=lr.attachment_url,
        attachment_name=lr.attachment_name,
        status=lr.status,
        reviewed_by=lr.reviewed_by,
        reviewer_name=lr.reviewer.full_name if lr.reviewer else None,
        review_comment=lr.review_comment,
        created_at=lr.created_at,
        updated_at=lr.updated_at,
    )


@router.post("", response_model=LeaveRequestOut, status_code=status.HTTP_201_CREATED)
def create_leave_request(
    payload: LeaveRequestCreate,
    current_user: User = Depends(require_roles(UserRole.INTERN)),
    db: Session = Depends(get_db),
) -> LeaveRequestOut:
    leave = LeaveRequest(
        user_id=current_user.id,
        start_date=payload.start_date,
        end_date=payload.end_date,
        reason=payload.reason.strip(),
        status=LeaveStatus.PENDING.value,
    )
    db.add(leave)
    db.flush()

    for sup_id in get_intern_supervisor_ids(db, current_user.id):
        create_notification(
            db,
            sup_id,
            "New Leave Request",
            f"{current_user.full_name} requested leave from {payload.start_date.isoformat()} to {payload.end_date.isoformat()}.",
            "leave_requested",
            "/supervisor/leave",
        )

    record_audit_log(db, current_user.id, "leave.created", "leave_request", leave.id)
    db.commit()

    created = db.scalar(
        select(LeaveRequest)
        .options(joinedload(LeaveRequest.user), joinedload(LeaveRequest.reviewer))
        .where(LeaveRequest.id == leave.id)
    )
    return _serialize_leave(created)


@router.post("/{leave_id}/attachment", response_model=LeaveRequestOut)
async def upload_leave_attachment(
    leave_id: UUID,
    file: UploadFile = File(...),
    current_user: User = Depends(require_roles(UserRole.INTERN)),
    db: Session = Depends(get_db),
) -> LeaveRequestOut:
    leave = db.get(LeaveRequest, leave_id)
    if not leave:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Leave request not found")
    if leave.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    file_url, file_name, _, _ = await save_uploaded_file(file, subfolder="leave")
    leave.attachment_url = file_url
    leave.attachment_name = file_name
    db.commit()

    updated = db.scalar(
        select(LeaveRequest)
        .options(joinedload(LeaveRequest.user), joinedload(LeaveRequest.reviewer))
        .where(LeaveRequest.id == leave.id)
    )
    return _serialize_leave(updated)


@router.get("", response_model=PaginatedResponse[LeaveRequestOut])
def list_leave_requests(
    status_filter: Optional[str] = None,
    user_id: Optional[UUID] = None,
    page: int = 1,
    page_size: int = 20,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedResponse[LeaveRequestOut]:
    safe_page, safe_size = pagination_params(page, page_size)
    stmt = select(LeaveRequest).options(
        joinedload(LeaveRequest.user), joinedload(LeaveRequest.reviewer)
    )

    if current_user.role == UserRole.INTERN.value:
        stmt = stmt.where(LeaveRequest.user_id == current_user.id)
    elif current_user.role == UserRole.SUPERVISOR.value:
        intern_ids = get_supervisor_intern_ids(db, current_user.id)
        if not intern_ids:
            return PaginatedResponse(items=[], total=0, page=safe_page, page_size=safe_size, total_pages=1)
        stmt = stmt.where(LeaveRequest.user_id.in_(intern_ids))

    if status_filter:
        stmt = stmt.where(LeaveRequest.status == status_filter)
    if user_id and current_user.role == UserRole.ADMIN.value:
        stmt = stmt.where(LeaveRequest.user_id == user_id)

    count_stmt = select(func.count()).select_from(stmt.with_only_columns(LeaveRequest.id).subquery())
    total = db.scalar(count_stmt) or 0
    rows = (
        db.scalars(
            stmt.order_by(LeaveRequest.created_at.desc())
            .offset((safe_page - 1) * safe_size)
            .limit(safe_size)
        )
        .unique()
        .all()
    )

    return PaginatedResponse(
        items=[_serialize_leave(r) for r in rows],
        total=total,
        page=safe_page,
        page_size=safe_size,
        total_pages=max(1, math.ceil(total / safe_size)),
    )


@router.patch("/{leave_id}", response_model=LeaveRequestOut)
def review_leave_request(
    leave_id: UUID,
    payload: LeaveRequestReview,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPERVISOR)),
    db: Session = Depends(get_db),
) -> LeaveRequestOut:
    leave = db.get(LeaveRequest, leave_id)
    if not leave:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Leave request not found")

    if leave.user_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot review your own leave request",
        )

    if current_user.role == UserRole.SUPERVISOR.value:
        intern_ids = get_supervisor_intern_ids(db, current_user.id)
        if leave.user_id not in intern_ids:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only review leave requests for interns assigned to you",
            )

    if leave.status != LeaveStatus.PENDING.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only pending leave requests can be reviewed",
        )

    leave.status = payload.status
    leave.reviewed_by = current_user.id
    leave.review_comment = payload.review_comment.strip() if payload.review_comment else None

    notif_type = (
        "leave_approved" if payload.status == LeaveStatus.APPROVED.value else "leave_rejected"
    )
    create_notification(
        db,
        leave.user_id,
        f"Leave Request {payload.status.title()}",
        f"Your leave request ({leave.start_date.isoformat()} to {leave.end_date.isoformat()}) was {payload.status}.",
        notif_type,
        "/intern/leave",
    )
    record_audit_log(
        db,
        current_user.id,
        f"leave.{payload.status}",
        "leave_request",
        leave.id,
    )
    db.commit()

    updated = db.scalar(
        select(LeaveRequest)
        .options(joinedload(LeaveRequest.user), joinedload(LeaveRequest.reviewer))
        .where(LeaveRequest.id == leave.id)
    )
    return _serialize_leave(updated)
