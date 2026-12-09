from datetime import date, datetime
from typing import List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


class ProjectCreate(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    description: str = Field(min_length=5, max_length=4000)
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    status: Literal["active", "on_hold", "completed", "archived"] = "active"
    member_ids: List[UUID] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_dates(self):
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("Project end date must be on or after start date")
        return self


class ProjectUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    description: Optional[str] = Field(default=None, min_length=5, max_length=4000)
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    status: Optional[Literal["active", "on_hold", "completed", "archived"]] = None

    @model_validator(mode="after")
    def validate_dates(self):
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("Project end date must be on or after start date")
        return self


class ProjectMemberAdd(BaseModel):
    user_id: UUID


class ProjectMemberOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    project_id: UUID
    user_id: UUID
    assigned_at: datetime
    full_name: str
    email: str
    role: str
    department: Optional[str] = None


class ProjectOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    description: str
    created_by: UUID
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    status: str
    created_at: datetime
    updated_at: datetime
    total_tasks: int = 0
    completed_tasks: int = 0
    progress_percent: float = 0.0
    members: List[ProjectMemberOut] = Field(default_factory=list)
