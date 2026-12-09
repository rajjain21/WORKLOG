import math
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, pagination_params, require_roles
from app.db.session import get_db
from app.models.enums import TaskStatus, UserRole
from app.models.project import Project, ProjectMember
from app.models.task import Task
from app.models.user import User
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.project import (
    ProjectCreate,
    ProjectMemberAdd,
    ProjectMemberOut,
    ProjectOut,
    ProjectUpdate,
)
from app.services.audit import record_audit_log
from app.services.notifications import create_notification
from app.services.permissions import assert_can_access_project, get_supervisor_intern_ids

router = APIRouter(prefix="/projects", tags=["Projects"])


def _serialize_project(db: Session, project: Project) -> ProjectOut:
    total_tasks = db.scalar(select(func.count(Task.id)).where(Task.project_id == project.id)) or 0
    completed_tasks = (
        db.scalar(
            select(func.count(Task.id)).where(
                Task.project_id == project.id,
                Task.status == TaskStatus.COMPLETED.value,
            )
        )
        or 0
    )
    progress = round((completed_tasks / total_tasks) * 100, 1) if total_tasks > 0 else 0.0

    members_out: List[ProjectMemberOut] = []
    for m in project.members:
        if m.user:
            members_out.append(
                ProjectMemberOut(
                    id=m.id,
                    project_id=m.project_id,
                    user_id=m.user_id,
                    assigned_at=m.assigned_at,
                    full_name=m.user.full_name,
                    email=m.user.email,
                    role=m.user.role,
                    department=m.user.department,
                )
            )

    return ProjectOut(
        id=project.id,
        name=project.name,
        description=project.description,
        created_by=project.created_by,
        start_date=project.start_date,
        end_date=project.end_date,
        status=project.status,
        created_at=project.created_at,
        updated_at=project.updated_at,
        total_tasks=total_tasks,
        completed_tasks=completed_tasks,
        progress_percent=progress,
        members=members_out,
    )


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPERVISOR)),
    db: Session = Depends(get_db),
) -> ProjectOut:
    project = Project(
        name=payload.name.strip(),
        description=payload.description.strip(),
        created_by=current_user.id,
        start_date=payload.start_date,
        end_date=payload.end_date,
        status=payload.status,
    )
    db.add(project)
    db.flush()

    member_ids = set(payload.member_ids)
    if current_user.role == UserRole.SUPERVISOR.value:
        member_ids.add(current_user.id)
        allowed_interns = get_supervisor_intern_ids(db, current_user.id)
    else:
        allowed_interns = None

    for uid in member_ids:
        target = db.get(User, uid)
        if not target or not target.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"User {uid} not found or inactive",
            )
        if (
            allowed_interns is not None
            and target.role == UserRole.INTERN.value
            and target.id not in allowed_interns
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Supervisors can only add interns assigned to them",
            )
        db.add(ProjectMember(project_id=project.id, user_id=target.id))
        if target.id != current_user.id:
            create_notification(
                db,
                target.id,
                "Added to Project",
                f"You have been added to project '{project.name}'.",
                "project_assigned",
                f"/{target.role}/projects",
            )

    record_audit_log(db, current_user.id, "project.created", "project", project.id, {"name": project.name})
    db.commit()

    created = db.scalar(
        select(Project)
        .options(joinedload(Project.members).joinedload(ProjectMember.user))
        .where(Project.id == project.id)
    )
    return _serialize_project(db, created)


@router.get("", response_model=PaginatedResponse[ProjectOut])
def list_projects(
    status_filter: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedResponse[ProjectOut]:
    safe_page, safe_size = pagination_params(page, page_size)
    stmt = select(Project).options(joinedload(Project.members).joinedload(ProjectMember.user))

    if current_user.role != UserRole.ADMIN.value:
        member_project_ids = select(ProjectMember.project_id).where(
            ProjectMember.user_id == current_user.id
        )
        stmt = stmt.where(
            (Project.id.in_(member_project_ids)) | (Project.created_by == current_user.id)
        )

    if status_filter:
        stmt = stmt.where(Project.status == status_filter)
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(Project.name.ilike(term) | Project.description.ilike(term))

    count_stmt = select(func.count()).select_from(stmt.with_only_columns(Project.id).subquery())
    total = db.scalar(count_stmt) or 0
    rows = (
        db.scalars(
            stmt.order_by(Project.created_at.desc())
            .offset((safe_page - 1) * safe_size)
            .limit(safe_size)
        )
        .unique()
        .all()
    )

    return PaginatedResponse(
        items=[_serialize_project(db, p) for p in rows],
        total=total,
        page=safe_page,
        page_size=safe_size,
        total_pages=max(1, math.ceil(total / safe_size)),
    )


@router.get("/{project_id}", response_model=ProjectOut)
def get_project(
    project_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectOut:
    assert_can_access_project(db, current_user, project_id)
    project = db.scalar(
        select(Project)
        .options(joinedload(Project.members).joinedload(ProjectMember.user))
        .where(Project.id == project_id)
    )
    return _serialize_project(db, project)


@router.patch("/{project_id}", response_model=ProjectOut)
def update_project(
    project_id: UUID,
    payload: ProjectUpdate,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPERVISOR)),
    db: Session = Depends(get_db),
) -> ProjectOut:
    project = assert_can_access_project(db, current_user, project_id)

    if payload.name is not None:
        project.name = payload.name.strip()
    if payload.description is not None:
        project.description = payload.description.strip()
    if payload.start_date is not None:
        project.start_date = payload.start_date
    if payload.end_date is not None:
        project.end_date = payload.end_date
    if project.start_date and project.end_date and project.end_date < project.start_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Project end date must be on or after start date",
        )
    if payload.status is not None:
        project.status = payload.status

    record_audit_log(db, current_user.id, "project.updated", "project", project.id)
    db.commit()

    updated = db.scalar(
        select(Project)
        .options(joinedload(Project.members).joinedload(ProjectMember.user))
        .where(Project.id == project.id)
    )
    return _serialize_project(db, updated)


@router.post("/{project_id}/members", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
def add_project_member(
    project_id: UUID,
    payload: ProjectMemberAdd,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPERVISOR)),
    db: Session = Depends(get_db),
) -> ProjectOut:
    project = assert_can_access_project(db, current_user, project_id)
    target = db.get(User, payload.user_id)
    if not target or not target.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found or inactive")

    if current_user.role == UserRole.SUPERVISOR.value and target.role == UserRole.INTERN.value:
        allowed_interns = get_supervisor_intern_ids(db, current_user.id)
        if target.id not in allowed_interns:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only add interns assigned to you",
            )

    existing = db.scalar(
        select(ProjectMember).where(
            ProjectMember.project_id == project.id,
            ProjectMember.user_id == target.id,
        )
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User is already a member of this project",
        )

    db.add(ProjectMember(project_id=project.id, user_id=target.id))
    create_notification(
        db,
        target.id,
        "Added to Project",
        f"You were added to '{project.name}'.",
        "project_assigned",
        f"/{target.role}/projects",
    )
    record_audit_log(
        db,
        current_user.id,
        "project.member_added",
        "project",
        project.id,
        {"member_id": str(target.id)},
    )
    db.commit()

    updated = db.scalar(
        select(Project)
        .options(joinedload(Project.members).joinedload(ProjectMember.user))
        .where(Project.id == project.id)
    )
    return _serialize_project(db, updated)


@router.delete("/{project_id}/members/{user_id}", response_model=MessageResponse)
def remove_project_member(
    project_id: UUID,
    user_id: UUID,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPERVISOR)),
    db: Session = Depends(get_db),
) -> MessageResponse:
    project = assert_can_access_project(db, current_user, project_id)
    member = db.scalar(
        select(ProjectMember).where(
            ProjectMember.project_id == project.id,
            ProjectMember.user_id == user_id,
        )
    )
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found in project")

    db.delete(member)
    record_audit_log(
        db,
        current_user.id,
        "project.member_removed",
        "project",
        project.id,
        {"member_id": str(user_id)},
    )
    db.commit()
    return MessageResponse(message="Member removed from project")
