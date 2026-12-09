from datetime import date, datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


class InternshipCreate(BaseModel):
    intern_id: UUID
    supervisor_id: UUID
    department: str = Field(min_length=2, max_length=100)
    internship_title: str = Field(min_length=2, max_length=200)
    start_date: date
    end_date: date
    status: Literal["planned", "active", "completed", "terminated"] = "active"
    completion_status: Literal["in_progress", "completed", "incomplete"] = "in_progress"

    @model_validator(mode="after")
    def validate_dates(self):
        if self.end_date < self.start_date:
            raise ValueError("End date must be on or after start date")
        return self


class InternshipUpdate(BaseModel):
    supervisor_id: Optional[UUID] = None
    department: Optional[str] = Field(default=None, min_length=2, max_length=100)
    internship_title: Optional[str] = Field(default=None, min_length=2, max_length=200)
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    status: Optional[Literal["planned", "active", "completed", "terminated"]] = None
    completion_status: Optional[Literal["in_progress", "completed", "incomplete"]] = None

    @model_validator(mode="after")
    def validate_dates(self):
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("End date must be on or after start date")
        return self


class PersonBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    full_name: str
    email: str
    role: str
    department: Optional[str] = None


class InternshipOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    intern_id: UUID
    supervisor_id: UUID
    department: str
    internship_title: str
    start_date: date
    end_date: date
    status: str
    completion_status: str
    created_at: datetime
    updated_at: datetime
    intern: Optional[PersonBrief] = None
    supervisor: Optional[PersonBrief] = None
