from datetime import date, datetime, time
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator


class AttendanceCreate(BaseModel):
    attendance_date: date
    status: Literal["present", "absent", "half_day", "leave"] = "present"
    check_in: Optional[time] = None
    check_out: Optional[time] = None
    notes: Optional[str] = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def validate_times(self):
        if self.check_in and self.check_out and self.check_out < self.check_in:
            raise ValueError("Check-out time cannot be earlier than check-in time")
        return self


class AttendanceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    user_name: Optional[str] = None
    attendance_date: date
    status: str
    check_in: Optional[time] = None
    check_out: Optional[time] = None
    notes: Optional[str] = None
    created_at: datetime


class AttendanceSummaryOut(BaseModel):
    total_days: int
    present_days: int
    half_days: int
    absent_days: int
    leave_days: int
    attendance_percentage: float


class LeaveRequestCreate(BaseModel):
    start_date: date
    end_date: date
    reason: str = Field(min_length=5, max_length=2000)

    @model_validator(mode="after")
    def validate_dates(self):
        if self.end_date < self.start_date:
            raise ValueError("End date must be on or after start date")
        return self


class LeaveRequestReview(BaseModel):
    status: Literal["approved", "rejected"]
    review_comment: Optional[str] = Field(default=None, max_length=1000)


class LeaveRequestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    user_name: Optional[str] = None
    start_date: date
    end_date: date
    reason: str
    attachment_url: Optional[str] = None
    attachment_name: Optional[str] = None
    status: str
    reviewed_by: Optional[UUID] = None
    reviewer_name: Optional[str] = None
    review_comment: Optional[str] = None
    created_at: datetime
    updated_at: datetime
