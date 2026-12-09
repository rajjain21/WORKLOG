from datetime import date, datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, model_validator


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    recipient_id: UUID
    title: str
    message: str
    type: str
    link: Optional[str] = None
    read_at: Optional[datetime] = None
    created_at: datetime


class ReportGenerateRequest(BaseModel):
    report_type: Literal["daily", "weekly", "monthly", "attendance", "project", "diary"]
    intern_id: Optional[UUID] = None
    project_id: Optional[UUID] = None
    period_start: Optional[date] = None
    period_end: Optional[date] = None

    @model_validator(mode="after")
    def validate_dates(self):
        if self.period_start and self.period_end and self.period_end < self.period_start:
            raise ValueError("period_end must be on or after period_start")
        return self


class GeneratedReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    subject_user_id: Optional[UUID] = None
    subject_user_name: Optional[str] = None
    project_id: Optional[UUID] = None
    report_type: str
    period_start: Optional[date] = None
    period_end: Optional[date] = None
    file_url: str
    file_name: str
    generated_at: datetime
