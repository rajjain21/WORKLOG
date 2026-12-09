import math
from datetime import date
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, pagination_params, require_roles
from app.api.routes.worklogs import (
    _assert_can_view_worklog,
    _load_worklog_or_404,
    _serialize_worklog,
)
from app.db.session import get_db
from app.models.enums import ReviewAction, UserRole, WorklogStatus
from app.models.user import User
from app.models.worklog import Worklog, WorklogReview
from app.schemas.common import PaginatedResponse
from app.schemas.worklog import WorklogOut, WorklogReviewCreate, WorklogReviewOut
from app.services.audit import record_audit_log
from app.services.notifications import create_notification
from app.services.permissions import assert_can_review_worklog, get_supervisor_intern_ids

router = APIRouter(tags=["Reviews"])


@router.get("/reviews/pending", response_model=PaginatedResponse[WorklogOut])
def list_pending_reviews(
    intern_id: Optional[UUID] = None,
    project_id: Optional[UUID] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    page: int = 1,
    page_size: int = 20,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPERVISOR)),
    db: Session = Depends(get_db),
) -> PaginatedResponse[WorklogOut]:
    safe_page, safe_size = pagination_params(page, page_size)
    stmt = (
        select(Worklog)
        .options(
            joinedload(Worklog.user),
            joinedload(Worklog.project),
            joinedload(Worklog.task),
            joinedload(Worklog.attachments),
            joinedload(Worklog.reviews).joinedload(WorklogReview.reviewer),
        )
        .where(Worklog.status == WorklogStatus.SUBMITTED.value)
    )

    if current_user.role == UserRole.SUPERVISOR.value:
        intern_ids = get_supervisor_intern_ids(db, current_user.id)
        if not intern_ids:
            return PaginatedResponse(items=[], total=0, page=safe_page, page_size=safe_size, total_pages=1)
        stmt = stmt.where(Worklog.user_id.in_(intern_ids))

    if intern_id:
        stmt = stmt.where(Worklog.user_id == intern_id)
    if project_id:
        stmt = stmt.where(Worklog.project_id == project_id)
    if date_from:
        stmt = stmt.where(Worklog.work_date >= date_from)
    if date_to:
        stmt = stmt.where(Worklog.work_date <= date_to)

    count_stmt = select(func.count()).select_from(stmt.with_only_columns(Worklog.id).subquery())
    total = db.scalar(count_stmt) or 0
    rows = (
        db.scalars(
            stmt.order_by(Worklog.submitted_at.asc(), Worklog.work_date.desc())
            .offset((safe_page - 1) * safe_size)
            .limit(safe_size)
        )
        .unique()
        .all()
    )

    return PaginatedResponse(
        items=[_serialize_worklog(w) for w in rows],
        total=total,
        page=safe_page,
        page_size=safe_size,
        total_pages=max(1, math.ceil(total / safe_size)),
    )


@router.post(
    "/worklogs/{worklog_id}/reviews",
    response_model=WorklogReviewOut,
    status_code=status.HTTP_201_CREATED,
)
def review_worklog(
    worklog_id: UUID,
    payload: WorklogReviewCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPERVISOR)),
    db: Session = Depends(get_db),
) -> WorklogReviewOut:
    wl = _load_worklog_or_404(db, worklog_id)
    assert_can_review_worklog(db, current_user, wl)

    if wl.status != WorklogStatus.SUBMITTED.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only submitted worklogs pending review can be reviewed",
        )

    clean_comment = payload.comment.strip() if payload.comment else None
    if payload.action == ReviewAction.CHANGES_REQUESTED.value and not clean_comment:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide feedback comments when requesting changes",
        )

    review = WorklogReview(
        worklog_id=wl.id,
        reviewer_id=current_user.id,
        action=payload.action,
        comment=clean_comment,
    )
    db.add(review)

    if payload.action == ReviewAction.APPROVED.value:
        wl.status = WorklogStatus.APPROVED.value
        notif_title = "Worklog Approved"
        notif_msg = f"Your worklog for {wl.work_date.isoformat()} was approved by {current_user.full_name}."
        notif_type = "worklog_approved"
    else:
        wl.status = WorklogStatus.CHANGES_REQUESTED.value
        notif_title = "Worklog Changes Requested"
        notif_msg = (
            f"{current_user.full_name} requested changes on your worklog for "
            f"{wl.work_date.isoformat()}: {clean_comment}"
        )
        notif_type = "worklog_changes_requested"

    create_notification(db, wl.user_id, notif_title, notif_msg, notif_type, "/intern/feedback")
    record_audit_log(
        db,
        current_user.id,
        f"worklog.{payload.action}",
        "worklog",
        wl.id,
        {"intern_id": str(wl.user_id)},
    )
    db.commit()
    db.refresh(review)
    return WorklogReviewOut(
        id=review.id,
        worklog_id=review.worklog_id,
        reviewer_id=review.reviewer_id,
        reviewer_name=current_user.full_name,
        action=review.action,
        comment=review.comment,
        created_at=review.created_at,
    )


@router.get("/worklogs/{worklog_id}/reviews", response_model=List[WorklogReviewOut])
def get_worklog_reviews(
    worklog_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[WorklogReviewOut]:
    wl = _load_worklog_or_404(db, worklog_id)
    _assert_can_view_worklog(db, current_user, wl)
    reviews = db.scalars(
        select(WorklogReview)
        .options(joinedload(WorklogReview.reviewer))
        .where(WorklogReview.worklog_id == wl.id)
        .order_by(WorklogReview.created_at.desc())
    ).all()
    return [
        WorklogReviewOut(
            id=r.id,
            worklog_id=r.worklog_id,
            reviewer_id=r.reviewer_id,
            reviewer_name=r.reviewer.full_name if r.reviewer else None,
            action=r.action,
            comment=r.comment,
            created_at=r.created_at,
        )
        for r in reviews
    ]
