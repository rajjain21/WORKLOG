import math
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, pagination_params, require_roles
from app.db.session import get_db
from app.models.enums import InternshipStatus, UserRole, WorklogStatus
from app.models.internship import Internship
from app.models.task import Task
from app.models.user import User
from app.models.worklog import Worklog, WorklogAttachment, WorklogReview, WorklogVersion
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.worklog import (
    WorklogAttachmentOut,
    WorklogCreate,
    WorklogOut,
    WorklogReviewOut,
    WorklogUpdate,
    WorklogVersionOut,
)
from app.services.audit import record_audit_log
from app.services.notifications import create_notification
from app.services.permissions import (
    assert_can_access_project,
    get_intern_supervisor_ids,
    get_supervisor_intern_ids,
)
from app.services.storage import save_uploaded_file

router = APIRouter(prefix="/worklogs", tags=["Worklogs"])


def _serialize_worklog(wl: Worklog) -> WorklogOut:
    return WorklogOut(
        id=wl.id,
        user_id=wl.user_id,
        intern_name=wl.user.full_name if wl.user else None,
        internship_id=wl.internship_id,
        project_id=wl.project_id,
        project_name=wl.project.name if wl.project else None,
        task_id=wl.task_id,
        task_title=wl.task.title if wl.task else None,
        work_date=wl.work_date,
        hours_spent=wl.hours_spent,
        description=wl.description,
        blockers=wl.blockers,
        status=wl.status,
        submitted_at=wl.submitted_at,
        created_at=wl.created_at,
        updated_at=wl.updated_at,
        attachments=[WorklogAttachmentOut.model_validate(a) for a in wl.attachments],
        reviews=[
            WorklogReviewOut(
                id=r.id,
                worklog_id=r.worklog_id,
                reviewer_id=r.reviewer_id,
                reviewer_name=r.reviewer.full_name if r.reviewer else None,
                action=r.action,
                comment=r.comment,
                created_at=r.created_at,
            )
            for r in wl.reviews
        ],
    )


def _load_worklog_or_404(db: Session, worklog_id: UUID) -> Worklog:
    wl = db.scalar(
        select(Worklog)
        .options(
            joinedload(Worklog.user),
            joinedload(Worklog.project),
            joinedload(Worklog.task),
            joinedload(Worklog.attachments),
            joinedload(Worklog.reviews).joinedload(WorklogReview.reviewer),
        )
        .where(Worklog.id == worklog_id)
    )
    if not wl:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Worklog not found")
    return wl


def _assert_can_view_worklog(db: Session, user: User, wl: Worklog) -> None:
    if user.role == UserRole.ADMIN.value:
        return
    if user.role == UserRole.INTERN.value:
        if wl.user_id != user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You cannot access another intern's worklogs",
            )
        return
    if user.role == UserRole.SUPERVISOR.value:
        intern_ids = get_supervisor_intern_ids(db, user.id)
        if wl.user_id not in intern_ids:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only view worklogs for your assigned interns",
            )
        return
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")


def _validate_daily_hours(
    db: Session, user_id: UUID, work_date: date, new_hours: Decimal, exclude_id: Optional[UUID] = None
) -> None:
    stmt = select(func.coalesce(func.sum(Worklog.hours_spent), 0)).where(
        Worklog.user_id == user_id,
        Worklog.work_date == work_date,
    )
    if exclude_id:
        stmt = stmt.where(Worklog.id != exclude_id)
    existing_total = Decimal(str(db.scalar(stmt) or 0))
    if existing_total + new_hours > Decimal("24"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Total logged hours for a single day cannot exceed 24 hours",
        )


def _create_version_snapshot(db: Session, wl: Worklog) -> None:
    current_max = (
        db.scalar(
            select(func.coalesce(func.max(WorklogVersion.version_number), 0)).where(
                WorklogVersion.worklog_id == wl.id
            )
        )
        or 0
    )
    snapshot = {
        "project_id": str(wl.project_id),
        "task_id": str(wl.task_id) if wl.task_id else None,
        "work_date": wl.work_date.isoformat(),
        "hours_spent": str(wl.hours_spent),
        "description": wl.description,
        "blockers": wl.blockers,
        "status": wl.status,
    }
    db.add(
        WorklogVersion(
            worklog_id=wl.id,
            version_number=current_max + 1,
            content_snapshot=snapshot,
        )
    )


def _notify_supervisors_on_submit(db: Session, intern: User, wl: Worklog) -> None:
    supervisor_ids = get_intern_supervisor_ids(db, intern.id)
    for sup_id in supervisor_ids:
        create_notification(
            db,
            sup_id,
            "Worklog Submitted for Review",
            f"{intern.full_name} submitted a worklog for {wl.work_date.isoformat()} ({wl.hours_spent}h).",
            "worklog_submitted",
            "/supervisor/reviews",
        )


@router.post("", response_model=WorklogOut, status_code=status.HTTP_201_CREATED)
def create_worklog(
    payload: WorklogCreate,
    current_user: User = Depends(require_roles(UserRole.INTERN)),
    db: Session = Depends(get_db),
) -> WorklogOut:
    assert_can_access_project(db, current_user, payload.project_id)

    if payload.task_id:
        task = db.get(Task, payload.task_id)
        if not task or task.project_id != payload.project_id or task.assigned_to != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected task does not belong to this project or is not assigned to you",
            )

    internship_id = payload.internship_id
    if internship_id:
        internship = db.get(Internship, internship_id)
        if not internship or internship.intern_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Invalid internship record",
            )
    else:
        active_internship = db.scalar(
            select(Internship)
            .where(
                Internship.intern_id == current_user.id,
                Internship.status == InternshipStatus.ACTIVE.value,
            )
            .order_by(Internship.start_date.desc())
        )
        internship_id = active_internship.id if active_internship else None

    _validate_daily_hours(db, current_user.id, payload.work_date, payload.hours_spent)

    initial_status = WorklogStatus.SUBMITTED.value if payload.submit else WorklogStatus.DRAFT.value
    wl = Worklog(
        user_id=current_user.id,
        internship_id=internship_id,
        project_id=payload.project_id,
        task_id=payload.task_id,
        work_date=payload.work_date,
        hours_spent=payload.hours_spent,
        description=payload.description.strip(),
        blockers=payload.blockers.strip() if payload.blockers else None,
        status=initial_status,
        submitted_at=datetime.now(timezone.utc) if payload.submit else None,
    )
    db.add(wl)
    db.flush()

    if payload.submit:
        _create_version_snapshot(db, wl)
        _notify_supervisors_on_submit(db, current_user, wl)
        record_audit_log(db, current_user.id, "worklog.submitted", "worklog", wl.id)
    else:
        record_audit_log(db, current_user.id, "worklog.created_draft", "worklog", wl.id)

    db.commit()
    return _serialize_worklog(_load_worklog_or_404(db, wl.id))


@router.get("", response_model=PaginatedResponse[WorklogOut])
def list_worklogs(
    status_filter: Optional[str] = None,
    project_id: Optional[UUID] = None,
    intern_id: Optional[UUID] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedResponse[WorklogOut]:
    safe_page, safe_size = pagination_params(page, page_size)
    stmt = select(Worklog).options(
        joinedload(Worklog.user),
        joinedload(Worklog.project),
        joinedload(Worklog.task),
        joinedload(Worklog.attachments),
        joinedload(Worklog.reviews).joinedload(WorklogReview.reviewer),
    )

    if current_user.role == UserRole.INTERN.value:
        stmt = stmt.where(Worklog.user_id == current_user.id)
    elif current_user.role == UserRole.SUPERVISOR.value:
        intern_ids = get_supervisor_intern_ids(db, current_user.id)
        if not intern_ids:
            return PaginatedResponse(items=[], total=0, page=safe_page, page_size=safe_size, total_pages=1)
        stmt = stmt.where(Worklog.user_id.in_(intern_ids))

    if status_filter:
        stmt = stmt.where(Worklog.status == status_filter)
    if project_id:
        stmt = stmt.where(Worklog.project_id == project_id)
    if intern_id:
        stmt = stmt.where(Worklog.user_id == intern_id)
    if date_from:
        stmt = stmt.where(Worklog.work_date >= date_from)
    if date_to:
        stmt = stmt.where(Worklog.work_date <= date_to)
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(or_(Worklog.description.ilike(term), Worklog.blockers.ilike(term)))

    count_stmt = select(func.count()).select_from(stmt.with_only_columns(Worklog.id).subquery())
    total = db.scalar(count_stmt) or 0
    rows = (
        db.scalars(
            stmt.order_by(Worklog.work_date.desc(), Worklog.created_at.desc())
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


@router.get("/{worklog_id}", response_model=WorklogOut)
def get_worklog(
    worklog_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> WorklogOut:
    wl = _load_worklog_or_404(db, worklog_id)
    _assert_can_view_worklog(db, current_user, wl)
    return _serialize_worklog(wl)


@router.patch("/{worklog_id}", response_model=WorklogOut)
def update_worklog(
    worklog_id: UUID,
    payload: WorklogUpdate,
    current_user: User = Depends(require_roles(UserRole.INTERN)),
    db: Session = Depends(get_db),
) -> WorklogOut:
    wl = _load_worklog_or_404(db, worklog_id)
    if wl.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only edit your own worklogs",
        )
    if wl.status not in (WorklogStatus.DRAFT.value, WorklogStatus.CHANGES_REQUESTED.value):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Approved or pending submitted worklogs cannot be edited directly",
        )

    target_project_id = payload.project_id or wl.project_id
    if payload.project_id:
        assert_can_access_project(db, current_user, payload.project_id)
        wl.project_id = payload.project_id

    if "task_id" in payload.model_fields_set:
        if payload.task_id is None:
            wl.task_id = None
        else:
            task = db.get(Task, payload.task_id)
            if not task or task.project_id != target_project_id or task.assigned_to != current_user.id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Selected task does not belong to this project or is not assigned to you",
                )
            wl.task_id = payload.task_id

    target_date = payload.work_date or wl.work_date
    target_hours = payload.hours_spent if payload.hours_spent is not None else wl.hours_spent
    _validate_daily_hours(db, current_user.id, target_date, target_hours, exclude_id=wl.id)

    if payload.work_date is not None:
        wl.work_date = payload.work_date
    if payload.hours_spent is not None:
        wl.hours_spent = payload.hours_spent
    if payload.description is not None:
        wl.description = payload.description.strip()
    if payload.blockers is not None:
        wl.blockers = payload.blockers.strip() or None

    record_audit_log(db, current_user.id, "worklog.updated", "worklog", wl.id)
    db.commit()
    return _serialize_worklog(_load_worklog_or_404(db, wl.id))


@router.post("/{worklog_id}/submit", response_model=WorklogOut)
def submit_worklog(
    worklog_id: UUID,
    current_user: User = Depends(require_roles(UserRole.INTERN)),
    db: Session = Depends(get_db),
) -> WorklogOut:
    wl = _load_worklog_or_404(db, worklog_id)
    if wl.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only submit your own worklogs",
        )
    if wl.status not in (WorklogStatus.DRAFT.value, WorklogStatus.CHANGES_REQUESTED.value):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only draft or returned worklogs can be submitted",
        )

    wl.status = WorklogStatus.SUBMITTED.value
    wl.submitted_at = datetime.now(timezone.utc)
    _create_version_snapshot(db, wl)
    _notify_supervisors_on_submit(db, current_user, wl)
    record_audit_log(db, current_user.id, "worklog.submitted", "worklog", wl.id)
    db.commit()
    return _serialize_worklog(_load_worklog_or_404(db, wl.id))


@router.get("/{worklog_id}/versions", response_model=List[WorklogVersionOut])
def list_worklog_versions(
    worklog_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[WorklogVersionOut]:
    wl = _load_worklog_or_404(db, worklog_id)
    _assert_can_view_worklog(db, current_user, wl)
    versions = db.scalars(
        select(WorklogVersion)
        .where(WorklogVersion.worklog_id == wl.id)
        .order_by(WorklogVersion.version_number.desc())
    ).all()
    return [WorklogVersionOut.model_validate(v) for v in versions]


@router.post(
    "/{worklog_id}/attachments",
    response_model=WorklogAttachmentOut,
    status_code=status.HTTP_201_CREATED,
)
async def upload_worklog_attachment(
    worklog_id: UUID,
    file: UploadFile = File(...),
    current_user: User = Depends(require_roles(UserRole.INTERN)),
    db: Session = Depends(get_db),
) -> WorklogAttachmentOut:
    wl = _load_worklog_or_404(db, worklog_id)
    if wl.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only attach files to your own worklogs",
        )
    if wl.status not in (WorklogStatus.DRAFT.value, WorklogStatus.CHANGES_REQUESTED.value):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Attachments can only be added to draft or returned worklogs",
        )

    file_url, file_name, file_type, file_size = await save_uploaded_file(file, subfolder="worklogs")
    attachment = WorklogAttachment(
        worklog_id=wl.id,
        uploaded_by=current_user.id,
        file_url=file_url,
        file_name=file_name,
        file_type=file_type,
        file_size=file_size,
    )
    db.add(attachment)
    db.commit()
    db.refresh(attachment)
    return WorklogAttachmentOut.model_validate(attachment)


@router.delete("/{worklog_id}/attachments/{attachment_id}", response_model=MessageResponse)
def delete_worklog_attachment(
    worklog_id: UUID,
    attachment_id: UUID,
    current_user: User = Depends(require_roles(UserRole.INTERN)),
    db: Session = Depends(get_db),
) -> MessageResponse:
    wl = _load_worklog_or_404(db, worklog_id)
    if wl.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    if wl.status not in (WorklogStatus.DRAFT.value, WorklogStatus.CHANGES_REQUESTED.value):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot remove attachments from submitted or approved worklogs",
        )

    attachment = db.get(WorklogAttachment, attachment_id)
    if not attachment or attachment.worklog_id != wl.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attachment not found")

    db.delete(attachment)
    db.commit()
    return MessageResponse(message="Attachment removed")


@router.delete("/{worklog_id}", response_model=MessageResponse)
def delete_draft_worklog(
    worklog_id: UUID,
    current_user: User = Depends(require_roles(UserRole.INTERN)),
    db: Session = Depends(get_db),
) -> MessageResponse:
    wl = _load_worklog_or_404(db, worklog_id)
    if wl.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    if wl.status != WorklogStatus.DRAFT.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only draft worklogs can be deleted",
        )

    record_audit_log(db, current_user.id, "worklog.deleted_draft", "worklog", wl.id)
    db.delete(wl)
    db.commit()
    return MessageResponse(message="Draft worklog deleted")
