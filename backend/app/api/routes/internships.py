import math
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, pagination_params, require_roles
from app.db.session import get_db
from app.models.enums import UserRole
from app.models.internship import Internship
from app.models.user import User
from app.schemas.common import PaginatedResponse
from app.schemas.internship import InternshipCreate, InternshipOut, InternshipUpdate
from app.services.audit import record_audit_log
from app.services.notifications import create_notification

router = APIRouter(prefix="/internships", tags=["Internships"])


@router.post("", response_model=InternshipOut, status_code=status.HTTP_201_CREATED)
def create_internship(
    payload: InternshipCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> InternshipOut:
    intern = db.get(User, payload.intern_id)
    if not intern or intern.role != UserRole.INTERN.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected user must have the intern role",
        )

    supervisor = db.get(User, payload.supervisor_id)
    if not supervisor or supervisor.role not in (UserRole.SUPERVISOR.value, UserRole.ADMIN.value):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected supervisor must have the supervisor or admin role",
        )

    internship = Internship(
        intern_id=intern.id,
        supervisor_id=supervisor.id,
        department=payload.department.strip(),
        internship_title=payload.internship_title.strip(),
        start_date=payload.start_date,
        end_date=payload.end_date,
        status=payload.status,
        completion_status=payload.completion_status,
    )
    db.add(internship)
    db.flush()

    create_notification(
        db,
        intern.id,
        "Internship Record Created",
        f"Your internship '{internship.internship_title}' has been set up with supervisor {supervisor.full_name}.",
        "internship_created",
        "/intern/dashboard",
    )
    create_notification(
        db,
        supervisor.id,
        "New Intern Assigned",
        f"{intern.full_name} has been assigned to you for '{internship.internship_title}'.",
        "internship_assigned",
        "/supervisor/interns",
    )
    record_audit_log(
        db,
        current_user.id,
        "internship.created",
        "internship",
        internship.id,
        {"intern_id": str(intern.id), "supervisor_id": str(supervisor.id)},
    )
    db.commit()

    created = db.scalar(
        select(Internship)
        .options(joinedload(Internship.intern), joinedload(Internship.supervisor))
        .where(Internship.id == internship.id)
    )
    return InternshipOut.model_validate(created)


@router.get("", response_model=PaginatedResponse[InternshipOut])
def list_internships(
    status_filter: Optional[str] = None,
    department: Optional[str] = None,
    intern_id: Optional[UUID] = None,
    supervisor_id: Optional[UUID] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedResponse[InternshipOut]:
    safe_page, safe_size = pagination_params(page, page_size)
    stmt = select(Internship).options(
        joinedload(Internship.intern), joinedload(Internship.supervisor)
    )

    if current_user.role == UserRole.INTERN.value:
        stmt = stmt.where(Internship.intern_id == current_user.id)
    elif current_user.role == UserRole.SUPERVISOR.value:
        stmt = stmt.where(Internship.supervisor_id == current_user.id)

    if status_filter:
        stmt = stmt.where(Internship.status == status_filter)
    if department:
        stmt = stmt.where(Internship.department.ilike(f"%{department.strip()}%"))
    if intern_id:
        stmt = stmt.where(Internship.intern_id == intern_id)
    if supervisor_id:
        stmt = stmt.where(Internship.supervisor_id == supervisor_id)
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            Internship.internship_title.ilike(term) | Internship.department.ilike(term)
        )

    count_stmt = select(func.count()).select_from(stmt.with_only_columns(Internship.id).subquery())
    total = db.scalar(count_stmt) or 0
    rows = db.scalars(
        stmt.order_by(Internship.created_at.desc())
        .offset((safe_page - 1) * safe_size)
        .limit(safe_size)
    ).unique().all()

    return PaginatedResponse(
        items=[InternshipOut.model_validate(r) for r in rows],
        total=total,
        page=safe_page,
        page_size=safe_size,
        total_pages=max(1, math.ceil(total / safe_size)),
    )


@router.get("/{internship_id}", response_model=InternshipOut)
def get_internship(
    internship_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> InternshipOut:
    internship = db.scalar(
        select(Internship)
        .options(joinedload(Internship.intern), joinedload(Internship.supervisor))
        .where(Internship.id == internship_id)
    )
    if not internship:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Internship not found")

    if current_user.role == UserRole.INTERN.value and internship.intern_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    if (
        current_user.role == UserRole.SUPERVISOR.value
        and internship.supervisor_id != current_user.id
    ):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    return InternshipOut.model_validate(internship)


@router.patch("/{internship_id}", response_model=InternshipOut)
def update_internship(
    internship_id: UUID,
    payload: InternshipUpdate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> InternshipOut:
    internship = db.get(Internship, internship_id)
    if not internship:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Internship not found")

    if payload.supervisor_id is not None:
        supervisor = db.get(User, payload.supervisor_id)
        if not supervisor or supervisor.role not in (UserRole.SUPERVISOR.value, UserRole.ADMIN.value):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Supervisor must have supervisor or admin role",
            )
        internship.supervisor_id = supervisor.id
    if payload.department is not None:
        internship.department = payload.department.strip()
    if payload.internship_title is not None:
        internship.internship_title = payload.internship_title.strip()
    if payload.start_date is not None:
        internship.start_date = payload.start_date
    if payload.end_date is not None:
        internship.end_date = payload.end_date
    if internship.end_date < internship.start_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="End date must be on or after start date",
        )
    if payload.status is not None:
        internship.status = payload.status
    if payload.completion_status is not None:
        internship.completion_status = payload.completion_status

    record_audit_log(db, current_user.id, "internship.updated", "internship", internship.id)
    db.commit()

    updated = db.scalar(
        select(Internship)
        .options(joinedload(Internship.intern), joinedload(Internship.supervisor))
        .where(Internship.id == internship.id)
    )
    return InternshipOut.model_validate(updated)
