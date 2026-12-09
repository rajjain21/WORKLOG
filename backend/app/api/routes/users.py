import math
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, pagination_params, require_roles
from app.core.security import hash_password
from app.db.session import get_db
from app.models.enums import InternshipCompletionStatus, InternshipStatus, UserRole
from app.models.internship import Internship
from app.models.user import RefreshToken, User
from app.schemas.common import PaginatedResponse
from app.schemas.user import UserCreate, UserOut, UserStatusUpdate, UserUpdate
from app.services.audit import record_audit_log
from app.services.notifications import create_notification
from app.services.permissions import assert_can_access_intern, get_supervisor_intern_ids

router = APIRouter(prefix="/users", tags=["Users"])


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> UserOut:
    email_normalized = payload.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == email_normalized))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with this email already exists",
        )

    user = User(
        full_name=payload.full_name.strip(),
        email=email_normalized,
        password_hash=hash_password(payload.password),
        role=payload.role,
        department=payload.department.strip() if payload.department else None,
        phone=payload.phone.strip() if payload.phone else None,
        bio=payload.bio.strip() if payload.bio else None,
        is_active=True,
    )
    db.add(user)
    db.flush()

    if (
        payload.role == UserRole.INTERN.value
        and payload.supervisor_id
        and payload.internship_start_date
        and payload.internship_end_date
    ):
        supervisor = db.get(User, payload.supervisor_id)
        if not supervisor or supervisor.role not in (
            UserRole.SUPERVISOR.value,
            UserRole.ADMIN.value,
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Assigned supervisor must be an active supervisor or administrator",
            )
        if payload.internship_end_date < payload.internship_start_date:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Internship end date must be on or after start date",
            )
        internship = Internship(
            intern_id=user.id,
            supervisor_id=supervisor.id,
            department=(payload.department or "Engineering").strip(),
            internship_title=(payload.internship_title or "Software Engineering Intern").strip(),
            start_date=payload.internship_start_date,
            end_date=payload.internship_end_date,
            status=InternshipStatus.ACTIVE.value,
            completion_status=InternshipCompletionStatus.IN_PROGRESS.value,
        )
        db.add(internship)
        create_notification(
            db,
            supervisor.id,
            "New Intern Assigned",
            f"{user.full_name} has been assigned to your supervision.",
            "internship_assigned",
            "/supervisor/interns",
        )

    record_audit_log(
        db,
        current_user.id,
        "user.created",
        "user",
        user.id,
        {"role": user.role, "email": user.email},
    )
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


@router.get("", response_model=PaginatedResponse[UserOut])
def list_users(
    role: Optional[str] = None,
    is_active: Optional[bool] = None,
    department: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPERVISOR)),
    db: Session = Depends(get_db),
) -> PaginatedResponse[UserOut]:
    safe_page, safe_size = pagination_params(page, page_size)
    stmt = select(User)

    if current_user.role == UserRole.SUPERVISOR.value:
        intern_ids = get_supervisor_intern_ids(db, current_user.id)
        if not intern_ids:
            return PaginatedResponse(items=[], total=0, page=safe_page, page_size=safe_size, total_pages=1)
        stmt = stmt.where(User.id.in_(intern_ids))

    if role:
        stmt = stmt.where(User.role == role)
    if is_active is not None:
        stmt = stmt.where(User.is_active == is_active)
    if department:
        stmt = stmt.where(User.department.ilike(f"%{department.strip()}%"))
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(or_(User.full_name.ilike(term), User.email.ilike(term)))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(
        stmt.order_by(User.created_at.desc())
        .offset((safe_page - 1) * safe_size)
        .limit(safe_size)
    ).all()

    total_pages = max(1, math.ceil(total / safe_size))
    return PaginatedResponse(
        items=[UserOut.model_validate(u) for u in rows],
        total=total,
        page=safe_page,
        page_size=safe_size,
        total_pages=total_pages,
    )


@router.get("/{user_id}", response_model=UserOut)
def get_user(
    user_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserOut:
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if current_user.id != user_id:
        assert_can_access_intern(db, current_user, user_id)

    return UserOut.model_validate(target)


@router.patch("/{user_id}", response_model=UserOut)
def update_user(
    user_id: UUID,
    payload: UserUpdate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> UserOut:
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if payload.full_name is not None:
        target.full_name = payload.full_name.strip()
    if payload.department is not None:
        target.department = payload.department.strip() or None
    if payload.phone is not None:
        target.phone = payload.phone.strip() or None
    if payload.bio is not None:
        target.bio = payload.bio.strip() or None

    record_audit_log(db, current_user.id, "user.updated", "user", target.id)
    db.commit()
    db.refresh(target)
    return UserOut.model_validate(target)


@router.patch("/{user_id}/status", response_model=UserOut)
def update_user_status(
    user_id: UUID,
    payload: UserStatusUpdate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> UserOut:
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if target.id == current_user.id and not payload.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot deactivate your own administrator account",
        )

    target.is_active = payload.is_active
    if not payload.is_active:
        db.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == target.id, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=datetime.now(timezone.utc))
        )

    record_audit_log(
        db,
        current_user.id,
        "user.status_changed",
        "user",
        target.id,
        {"is_active": payload.is_active},
    )
    db.commit()
    db.refresh(target)
    return UserOut.model_validate(target)
