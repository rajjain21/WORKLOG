import math
from datetime import date
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, pagination_params, require_roles
from app.db.session import get_db
from app.models.enums import TaskStatus, UserRole
from app.models.project import Project, ProjectMember
from app.models.task import Task, TaskComment
from app.models.user import User
from app.schemas.common import PaginatedResponse
from app.schemas.task import (
    TaskCommentCreate,
    TaskCommentOut,
    TaskCreate,
    TaskOut,
    TaskStatusUpdate,
    TaskUpdate,
)
from app.services.audit import record_audit_log
from app.services.notifications import create_notification
from app.services.permissions import (
    assert_can_access_project,
    get_supervisor_intern_ids,
    get_user_project_ids,
)

router = APIRouter(prefix="/tasks", tags=["Tasks"])


def _serialize_task(task: Task) -> TaskOut:
    today = date.today()
    is_overdue = bool(
        task.due_date
        and task.due_date < today
        and task.status != TaskStatus.COMPLETED.value
    )
    comments_out = [
        TaskCommentOut(
            id=c.id,
            task_id=c.task_id,
            author_id=c.author_id,
            author_name=c.author.full_name if c.author else "User",
            author_role=c.author.role if c.author else "intern",
            content=c.content,
            created_at=c.created_at,
        )
        for c in sorted(task.comments, key=lambda x: x.created_at)
    ]
    return TaskOut(
        id=task.id,
        project_id=task.project_id,
        project_name=task.project.name if task.project else None,
        title=task.title,
        description=task.description,
        assigned_to=task.assigned_to,
        assignee_name=task.assignee.full_name if task.assignee else None,
        created_by=task.created_by,
        creator_name=task.creator.full_name if task.creator else None,
        priority=task.priority,
        status=task.status,
        start_date=task.start_date,
        due_date=task.due_date,
        is_overdue=is_overdue,
        created_at=task.created_at,
        updated_at=task.updated_at,
        comments=comments_out,
    )


def _load_task_or_404(db: Session, task_id: UUID) -> Task:
    task = db.scalar(
        select(Task)
        .options(
            joinedload(Task.project),
            joinedload(Task.assignee),
            joinedload(Task.creator),
            joinedload(Task.comments).joinedload(TaskComment.author),
        )
        .where(Task.id == task_id)
    )
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    return task


def _assert_can_view_task(db: Session, user: User, task: Task) -> None:
    if user.role == UserRole.ADMIN.value:
        return
    if user.role == UserRole.INTERN.value:
        if task.assigned_to != user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only view tasks assigned to you",
            )
        return
    if user.role == UserRole.SUPERVISOR.value:
        project_ids = get_user_project_ids(db, user.id)
        intern_ids = get_supervisor_intern_ids(db, user.id)
        if (
            task.project_id not in project_ids
            and task.assigned_to not in intern_ids
            and task.created_by != user.id
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have access to this task",
            )


@router.post("", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
def create_task(
    payload: TaskCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPERVISOR)),
    db: Session = Depends(get_db),
) -> TaskOut:
    project = assert_can_access_project(db, current_user, payload.project_id)
    assignee = db.get(User, payload.assigned_to)
    if not assignee or not assignee.is_active or assignee.role != UserRole.INTERN.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tasks must be assigned to an active intern",
        )

    if current_user.role == UserRole.SUPERVISOR.value:
        allowed_interns = get_supervisor_intern_ids(db, current_user.id)
        if assignee.id not in allowed_interns:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only assign tasks to interns assigned to you",
            )

    membership = db.scalar(
        select(ProjectMember).where(
            ProjectMember.project_id == project.id,
            ProjectMember.user_id == assignee.id,
        )
    )
    if not membership:
        db.add(ProjectMember(project_id=project.id, user_id=assignee.id))

    task = Task(
        project_id=project.id,
        title=payload.title.strip(),
        description=payload.description.strip() if payload.description else None,
        assigned_to=assignee.id,
        created_by=current_user.id,
        priority=payload.priority,
        status=payload.status,
        start_date=payload.start_date,
        due_date=payload.due_date,
    )
    db.add(task)
    db.flush()

    create_notification(
        db,
        assignee.id,
        "New Task Assigned",
        f"You were assigned '{task.title}' in project '{project.name}'.",
        "task_assigned",
        "/intern/tasks",
    )
    record_audit_log(
        db,
        current_user.id,
        "task.created",
        "task",
        task.id,
        {"project_id": str(project.id), "assigned_to": str(assignee.id)},
    )
    db.commit()
    return _serialize_task(_load_task_or_404(db, task.id))


@router.get("", response_model=PaginatedResponse[TaskOut])
def list_tasks(
    project_id: Optional[UUID] = None,
    assigned_to: Optional[UUID] = None,
    status_filter: Optional[str] = None,
    priority: Optional[str] = None,
    overdue: Optional[bool] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedResponse[TaskOut]:
    safe_page, safe_size = pagination_params(page, page_size)
    stmt = select(Task).options(
        joinedload(Task.project),
        joinedload(Task.assignee),
        joinedload(Task.creator),
        joinedload(Task.comments).joinedload(TaskComment.author),
    )

    if current_user.role == UserRole.INTERN.value:
        stmt = stmt.where(Task.assigned_to == current_user.id)
    elif current_user.role == UserRole.SUPERVISOR.value:
        project_ids = get_user_project_ids(db, current_user.id)
        intern_ids = get_supervisor_intern_ids(db, current_user.id)
        stmt = stmt.where(
            or_(
                Task.project_id.in_(project_ids) if project_ids else False,
                Task.assigned_to.in_(intern_ids) if intern_ids else False,
                Task.created_by == current_user.id,
            )
        )

    if project_id:
        stmt = stmt.where(Task.project_id == project_id)
    if assigned_to:
        stmt = stmt.where(Task.assigned_to == assigned_to)
    if status_filter:
        stmt = stmt.where(Task.status == status_filter)
    if priority:
        stmt = stmt.where(Task.priority == priority)
    if overdue is True:
        stmt = stmt.where(
            Task.due_date.is_not(None),
            Task.due_date < date.today(),
            Task.status != TaskStatus.COMPLETED.value,
        )
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(or_(Task.title.ilike(term), Task.description.ilike(term)))

    count_stmt = select(func.count()).select_from(stmt.with_only_columns(Task.id).subquery())
    total = db.scalar(count_stmt) or 0
    rows = (
        db.scalars(
            stmt.order_by(Task.created_at.desc())
            .offset((safe_page - 1) * safe_size)
            .limit(safe_size)
        )
        .unique()
        .all()
    )

    return PaginatedResponse(
        items=[_serialize_task(t) for t in rows],
        total=total,
        page=safe_page,
        page_size=safe_size,
        total_pages=max(1, math.ceil(total / safe_size)),
    )


@router.get("/{task_id}", response_model=TaskOut)
def get_task(
    task_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TaskOut:
    task = _load_task_or_404(db, task_id)
    _assert_can_view_task(db, current_user, task)
    return _serialize_task(task)


@router.patch("/{task_id}", response_model=TaskOut)
def update_task(
    task_id: UUID,
    payload: TaskUpdate,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.SUPERVISOR)),
    db: Session = Depends(get_db),
) -> TaskOut:
    task = _load_task_or_404(db, task_id)
    _assert_can_view_task(db, current_user, task)

    if payload.title is not None:
        task.title = payload.title.strip()
    if payload.description is not None:
        task.description = payload.description.strip() or None
    if payload.assigned_to is not None:
        assignee = db.get(User, payload.assigned_to)
        if not assignee or not assignee.is_active or assignee.role != UserRole.INTERN.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Task must be assigned to an active intern",
            )
        if current_user.role == UserRole.SUPERVISOR.value:
            if assignee.id not in get_supervisor_intern_ids(db, current_user.id):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You can only assign tasks to your assigned interns",
                )
        task.assigned_to = assignee.id
    if payload.priority is not None:
        task.priority = payload.priority
    if payload.status is not None:
        task.status = payload.status
    if payload.start_date is not None:
        task.start_date = payload.start_date
    if payload.due_date is not None:
        task.due_date = payload.due_date
    if task.start_date and task.due_date and task.due_date < task.start_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Due date must be on or after start date",
        )

    record_audit_log(db, current_user.id, "task.updated", "task", task.id)
    db.commit()
    return _serialize_task(_load_task_or_404(db, task.id))


@router.patch("/{task_id}/status", response_model=TaskOut)
def update_task_status(
    task_id: UUID,
    payload: TaskStatusUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TaskOut:
    task = _load_task_or_404(db, task_id)
    _assert_can_view_task(db, current_user, task)

    if current_user.role == UserRole.INTERN.value and task.assigned_to != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only update your own tasks",
        )

    old_status = task.status
    task.status = payload.status
    if current_user.role == UserRole.INTERN.value and task.created_by != current_user.id:
        create_notification(
            db,
            task.created_by,
            "Task Status Updated",
            f"{current_user.full_name} moved '{task.title}' to {payload.status.replace('_', ' ')}.",
            "task_updated",
            "/supervisor/tasks",
        )
    record_audit_log(
        db,
        current_user.id,
        "task.status_changed",
        "task",
        task.id,
        {"from": old_status, "to": payload.status},
    )
    db.commit()
    return _serialize_task(_load_task_or_404(db, task.id))


@router.post("/{task_id}/comments", response_model=TaskCommentOut, status_code=status.HTTP_201_CREATED)
def add_task_comment(
    task_id: UUID,
    payload: TaskCommentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TaskCommentOut:
    task = _load_task_or_404(db, task_id)
    _assert_can_view_task(db, current_user, task)

    comment = TaskComment(
        task_id=task.id,
        author_id=current_user.id,
        content=payload.content.strip(),
    )
    db.add(comment)
    db.flush()

    notify_user_id = task.created_by if current_user.id == task.assigned_to else task.assigned_to
    if notify_user_id != current_user.id:
        target = db.get(User, notify_user_id)
        if target:
            create_notification(
                db,
                target.id,
                "New Task Comment",
                f"{current_user.full_name} commented on '{task.title}'.",
                "task_comment",
                f"/{target.role}/tasks",
            )

    db.commit()
    db.refresh(comment)
    return TaskCommentOut(
        id=comment.id,
        task_id=comment.task_id,
        author_id=comment.author_id,
        author_name=current_user.full_name,
        author_role=current_user.role,
        content=comment.content,
        created_at=comment.created_at,
    )
