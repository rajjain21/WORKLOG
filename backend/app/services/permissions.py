from typing import Set
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.enums import UserRole
from app.models.internship import Internship
from app.models.project import Project, ProjectMember
from app.models.user import User
from app.models.worklog import Worklog


def get_supervisor_intern_ids(db: Session, supervisor_id: UUID) -> Set[UUID]:
    rows = db.scalars(
        select(Internship.intern_id).where(Internship.supervisor_id == supervisor_id)
    ).all()
    return set(rows)


def get_user_project_ids(db: Session, user_id: UUID) -> Set[UUID]:
    rows = db.scalars(
        select(ProjectMember.project_id).where(ProjectMember.user_id == user_id)
    ).all()
    return set(rows)


def get_intern_supervisor_ids(db: Session, intern_id: UUID) -> Set[UUID]:
    rows = db.scalars(
        select(Internship.supervisor_id).where(Internship.intern_id == intern_id)
    ).all()
    return set(rows)


def assert_can_access_project(db: Session, user: User, project_id: UUID) -> Project:
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    if user.role == UserRole.ADMIN.value:
        return project

    member = db.scalar(
        select(ProjectMember).where(
            ProjectMember.project_id == project_id,
            ProjectMember.user_id == user.id,
        )
    )
    if not member and project.created_by != user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this project",
        )
    return project


def assert_can_access_intern(db: Session, user: User, intern_id: UUID) -> None:
    if user.role == UserRole.ADMIN.value:
        return
    if user.role == UserRole.INTERN.value:
        if user.id != intern_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You cannot access another intern's records",
            )
        return
    if user.role == UserRole.SUPERVISOR.value:
        assigned_interns = get_supervisor_intern_ids(db, user.id)
        if intern_id not in assigned_interns:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This intern is not assigned to you",
            )
        return
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")


def assert_can_review_worklog(db: Session, reviewer: User, worklog: Worklog) -> None:
    if reviewer.role == UserRole.INTERN.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Interns cannot review or approve worklogs",
        )
    if reviewer.id == worklog.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Users cannot review their own worklogs",
        )
    if reviewer.role == UserRole.ADMIN.value:
        return
    if reviewer.role == UserRole.SUPERVISOR.value:
        assigned_interns = get_supervisor_intern_ids(db, reviewer.id)
        if worklog.user_id not in assigned_interns:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only review worklogs for interns assigned to you",
            )
        return
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
