from datetime import date, datetime
from decimal import Decimal
from typing import Any, Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class WorklogCreate(BaseModel):
    project_id: UUID
    task_id: Optional[UUID] = None
    internship_id: Optional[UUID] = None
    work_date: date
    hours_spent: Decimal = Field(gt=0, le=16, decimal_places=2)
    description: str = Field(min_length=5, max_length=5000)
    blockers: Optional[str] = Field(default=None, max_length=2000)
    submit: bool = False


class WorklogUpdate(BaseModel):
    project_id: Optional[UUID] = None
    task_id: Optional[UUID] = None
    work_date: Optional[date] = None
    hours_spent: Optional[Decimal] = Field(default=None, gt=0, le=16, decimal_places=2)
    description: Optional[str] = Field(default=None, min_length=5, max_length=5000)
    blockers: Optional[str] = Field(default=None, max_length=2000)


class WorklogAttachmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    worklog_id: UUID
    uploaded_by: UUID
    file_url: str
    file_name: str
    file_type: str
    file_size: int
    created_at: datetime


class WorklogVersionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    worklog_id: UUID
    version_number: int
    content_snapshot: Dict[str, Any]
    created_at: datetime


class WorklogReviewCreate(BaseModel):
    action: Literal["approved", "changes_requested"]
    comment: Optional[str] = Field(default=None, max_length=2000)


class WorklogReviewOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    worklog_id: UUID
    reviewer_id: UUID
    reviewer_name: Optional[str] = None
    action: str
    comment: Optional[str] = None
    created_at: datetime


class WorklogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    intern_name: Optional[str] = None
    internship_id: Optional[UUID] = None
    project_id: UUID
    project_name: Optional[str] = None
    task_id: Optional[UUID] = None
    task_title: Optional[str] = None
    work_date: date
    hours_spent: Decimal
    description: str
    blockers: Optional[str] = None
    status: str
    submitted_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    attachments: List[WorklogAttachmentOut] = Field(default_factory=list)
    reviews: List[WorklogReviewOut] = Field(default_factory=list)
