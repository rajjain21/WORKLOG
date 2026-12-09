import uuid
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.models.attendance import Attendance
from app.models.enums import AttendanceStatus, ReportType, TaskStatus, WorklogStatus
from app.models.internship import Internship
from app.models.project import Project
from app.models.task import Task
from app.models.user import User
from app.models.worklog import Worklog, WorklogReview


class NumberedCanvas(canvas.Canvas):
    """Canvas that renders a clean corporate header/footer with Page X of Y."""

    def __init__(self, *args: Any, report_title: str = "Worklog Report", **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        self._saved_page_states: List[dict] = []
        self._report_title = report_title

    def showPage(self) -> None:
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self) -> None:
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self._draw_chrome(num_pages)
            super().showPage()
        super().save()

    def _draw_chrome(self, page_count: int) -> None:
        width, height = A4
        self.saveState()
        # Top subtle rule
        self.setStrokeColor(colors.HexColor("#9ACBD0"))
        self.setLineWidth(0.8)
        self.line(18 * mm, height - 16 * mm, width - 18 * mm, height - 16 * mm)

        self.setFont("Helvetica-Bold", 8.5)
        self.setFillColor(colors.HexColor("#006A71"))
        self.drawString(18 * mm, height - 13 * mm, "WORKLOG  |  Internship Operations & Documentation")
        self.setFont("Helvetica", 8.5)
        self.setFillColor(colors.HexColor("#48A6A7"))
        self.drawRightString(width - 18 * mm, height - 13 * mm, self._report_title)

        # Bottom rule & page numbering
        self.line(18 * mm, 15 * mm, width - 18 * mm, 15 * mm)
        self.setFont("Helvetica", 8)
        self.setFillColor(colors.HexColor("#64748B"))
        self.drawString(
            18 * mm,
            10.5 * mm,
            f"Generated {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}  •  Verified System Record",
        )
        self.drawRightString(width - 18 * mm, 10.5 * mm, f"Page {self._pageNumber} of {page_count}")
        self.restoreState()


def _styles():
    base = getSampleStyleSheet()
    return {
        "title": ParagraphStyle(
            "WlTitle",
            parent=base["Heading1"],
            fontName="Helvetica-Bold",
            fontSize=18,
            leading=22,
            textColor=colors.HexColor("#0F172A"),
            spaceAfter=4,
        ),
        "subtitle": ParagraphStyle(
            "WlSubtitle",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=10,
            leading=14,
            textColor=colors.HexColor("#475569"),
            spaceAfter=12,
        ),
        "section": ParagraphStyle(
            "WlSection",
            parent=base["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=12,
            leading=16,
            textColor=colors.HexColor("#1E293B"),
            spaceBefore=12,
            spaceAfter=6,
        ),
        "body": ParagraphStyle(
            "WlBody",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9.2,
            leading=13,
            textColor=colors.HexColor("#1E293B"),
        ),
        "muted": ParagraphStyle(
            "WlMuted",
            parent=base["Normal"],
            fontName="Helvetica-Oblique",
            fontSize=9,
            leading=12,
            textColor=colors.HexColor("#64748B"),
        ),
        "cell": ParagraphStyle(
            "WlCell",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.5,
            leading=11.5,
            textColor=colors.HexColor("#0F172A"),
        ),
        "cell_bold": ParagraphStyle(
            "WlCellBold",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=11.5,
            textColor=colors.HexColor("#0F172A"),
        ),
    }


def _styled_table(data: List[List[Any]], col_widths: List[float]) -> Table:
    tbl = Table(data, colWidths=col_widths, repeatRows=1)
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#006A71")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, 0), 8.5),
                ("BOTTOMPADDING", (0, 0), (-1, 0), 7),
                ("TOPPADDING", (0, 0), (-1, 0), 7),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F2EFE7")]),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#9ACBD0")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 1), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 1), (-1, -1), 5),
            ]
        )
    )
    return tbl


def _meta_grid(pairs: List[Tuple[str, str]], styles: dict) -> Table:
    rows = []
    for i in range(0, len(pairs), 2):
        left_k, left_v = pairs[i]
        right_k, right_v = pairs[i + 1] if i + 1 < len(pairs) else ("", "")
        rows.append(
            [
                Paragraph(f"<b>{escape(left_k)}:</b> {escape(left_v)}", styles["cell"]),
                Paragraph(
                    f"<b>{escape(right_k)}:</b> {escape(right_v)}" if right_k else "",
                    styles["cell"],
                ),
            ]
        )
    tbl = Table(rows, colWidths=[87 * mm, 87 * mm])
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#F2EFE7")),
                ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#48A6A7")),
                ("INNERGRID", (0, 0), (-1, -1), 0.3, colors.HexColor("#9ACBD0")),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    return tbl


def get_approved_worklog_summary(
    db: Session,
    intern_id: Optional[UUID] = None,
    period_start: Optional[date] = None,
    period_end: Optional[date] = None,
) -> Dict[str, Any]:
    stmt = (
        select(Worklog)
        .options(
            joinedload(Worklog.user),
            joinedload(Worklog.project),
            joinedload(Worklog.task),
            joinedload(Worklog.reviews).joinedload(WorklogReview.reviewer),
        )
        .where(Worklog.status == WorklogStatus.APPROVED.value)
    )
    if intern_id:
        stmt = stmt.where(Worklog.user_id == intern_id)
    if period_start:
        stmt = stmt.where(Worklog.work_date >= period_start)
    if period_end:
        stmt = stmt.where(Worklog.work_date <= period_end)

    logs = db.scalars(stmt.order_by(Worklog.work_date.asc())).unique().all()
    total_hours = sum((Decimal(str(l.hours_spent)) for l in logs), Decimal("0"))
    return {
        "total_entries": len(logs),
        "total_hours": float(total_hours),
        "entries": [
            {
                "id": str(l.id),
                "work_date": l.work_date.isoformat(),
                "intern_name": l.user.full_name if l.user else "Intern",
                "project_name": l.project.name if l.project else "Project",
                "task_title": l.task.title if l.task else None,
                "hours_spent": float(l.hours_spent),
                "description": l.description,
                "latest_feedback": l.reviews[0].comment if l.reviews else None,
            }
            for l in logs
        ],
    }


def generate_pdf_report(
    db: Session,
    report_type: str,
    requested_by: User,
    subject_intern: Optional[User] = None,
    project: Optional[Project] = None,
    period_start: Optional[date] = None,
    period_end: Optional[date] = None,
) -> Tuple[Path, str]:
    settings = get_settings()
    today = date.today()
    if period_end is None:
        period_end = today
    if period_start is None:
        if report_type == ReportType.DAILY.value:
            period_start = period_end
        elif report_type == ReportType.WEEKLY.value:
            period_start = period_end - timedelta(days=6)
        elif report_type in (ReportType.MONTHLY.value, ReportType.ATTENDANCE.value):
            period_start = period_end.replace(day=1)
        else:
            period_start = period_end - timedelta(days=90)

    styles = _styles()
    title_map = {
        ReportType.DAILY.value: "Daily Work Report",
        ReportType.WEEKLY.value: "Weekly Internship Report",
        ReportType.MONTHLY.value: "Monthly Internship Report",
        ReportType.ATTENDANCE.value: "Attendance Summary Report",
        ReportType.PROJECT.value: "Project Progress Report",
        ReportType.DIARY.value: "Complete Internship Diary",
    }
    report_title = title_map.get(report_type, "Worklog Report")

    filename = f"worklog_{report_type}_{uuid.uuid4().hex[:10]}.pdf"
    output_path = settings.reports_path / filename

    doc = SimpleDocTemplate(
        str(output_path),
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=22 * mm,
        bottomMargin=20 * mm,
        title=report_title,
        author=requested_by.full_name,
    )

    story: List[Any] = [
        Paragraph(escape(report_title), styles["title"]),
        Paragraph(
            f"Reporting Period: {period_start.isoformat()} to {period_end.isoformat()}",
            styles["subtitle"],
        ),
    ]

    if report_type == ReportType.PROJECT.value and project is not None:
        tasks = (
            db.scalars(
                select(Task)
                .options(joinedload(Task.assignee))
                .where(Task.project_id == project.id)
                .order_by(Task.created_at.asc())
            )
            .unique()
            .all()
        )
        completed_count = sum(1 for t in tasks if t.status == TaskStatus.COMPLETED.value)
        progress_pct = round((completed_count / len(tasks)) * 100, 1) if tasks else 0.0
        approved_logs = (
            db.scalars(
                select(Worklog)
                .options(joinedload(Worklog.user), joinedload(Worklog.task))
                .where(
                    Worklog.project_id == project.id,
                    Worklog.status == WorklogStatus.APPROVED.value,
                    Worklog.work_date >= period_start,
                    Worklog.work_date <= period_end,
                )
                .order_by(Worklog.work_date.asc())
            )
            .unique()
            .all()
        )
        total_hours = sum((Decimal(str(l.hours_spent)) for l in approved_logs), Decimal("0"))

        story.append(
            _meta_grid(
                [
                    ("Project", project.name),
                    ("Status", project.status.replace("_", " ").title()),
                    ("Tasks Completed", f"{completed_count} / {len(tasks)} ({progress_pct}%)"),
                    ("Approved Hours", f"{total_hours} hrs"),
                ],
                styles,
            )
        )
        story.append(Spacer(1, 8))
        story.append(Paragraph("Project Overview", styles["section"]))
        story.append(Paragraph(escape(project.description), styles["body"]))

        story.append(Paragraph("Task Breakdown", styles["section"]))
        if tasks:
            task_rows = [["Task Title", "Assignee", "Priority", "Status", "Due Date"]]
            for t in tasks:
                task_rows.append(
                    [
                        Paragraph(escape(t.title), styles["cell"]),
                        Paragraph(escape(t.assignee.full_name if t.assignee else "-"), styles["cell"]),
                        t.priority.title(),
                        t.status.replace("_", " ").title(),
                        t.due_date.isoformat() if t.due_date else "-",
                    ]
                )
            story.append(_styled_table(task_rows, [62 * mm, 38 * mm, 22 * mm, 27 * mm, 25 * mm]))
        else:
            story.append(Paragraph("No tasks recorded for this project.", styles["muted"]))

        story.append(Paragraph("Approved Project Worklogs", styles["section"]))
        if approved_logs:
            log_rows = [["Date", "Intern", "Hours", "Verified Activity"]]
            for l in approved_logs:
                log_rows.append(
                    [
                        l.work_date.isoformat(),
                        Paragraph(escape(l.user.full_name if l.user else "-"), styles["cell"]),
                        f"{l.hours_spent}h",
                        Paragraph(escape(l.description), styles["cell"]),
                    ]
                )
            story.append(_styled_table(log_rows, [25 * mm, 35 * mm, 16 * mm, 98 * mm]))
        else:
            story.append(
                Paragraph("No approved worklogs recorded for this project in the period.", styles["muted"])
            )

    else:
        intern_user = subject_intern or requested_by
        internship = db.scalar(
            select(Internship)
            .options(joinedload(Internship.supervisor))
            .where(Internship.intern_id == intern_user.id)
            .order_by(Internship.start_date.desc())
        )
        supervisor_name = (
            internship.supervisor.full_name if internship and internship.supervisor else "Unassigned"
        )
        internship_title = internship.internship_title if internship else "Internship Program"
        department = internship.department if internship else (intern_user.department or "General")

        att_records = db.scalars(
            select(Attendance)
            .where(
                Attendance.user_id == intern_user.id,
                Attendance.attendance_date >= period_start,
                Attendance.attendance_date <= period_end,
            )
            .order_by(Attendance.attendance_date.asc())
        ).all()
        present_cnt = sum(1 for a in att_records if a.status == AttendanceStatus.PRESENT.value)
        half_cnt = sum(1 for a in att_records if a.status == AttendanceStatus.HALF_DAY.value)
        absent_cnt = sum(1 for a in att_records if a.status == AttendanceStatus.ABSENT.value)
        leave_cnt = sum(1 for a in att_records if a.status == AttendanceStatus.LEAVE.value)
        att_pct = (
            round(((present_cnt + 0.5 * half_cnt) / len(att_records)) * 100, 1)
            if att_records
            else 0.0
        )

        approved_logs = (
            db.scalars(
                select(Worklog)
                .options(
                    joinedload(Worklog.project),
                    joinedload(Worklog.task),
                    joinedload(Worklog.reviews).joinedload(WorklogReview.reviewer),
                )
                .where(
                    Worklog.user_id == intern_user.id,
                    Worklog.status == WorklogStatus.APPROVED.value,
                    Worklog.work_date >= period_start,
                    Worklog.work_date <= period_end,
                )
                .order_by(Worklog.work_date.asc())
            )
            .unique()
            .all()
        )
        total_hours = sum((Decimal(str(l.hours_spent)) for l in approved_logs), Decimal("0"))
        project_names = sorted({l.project.name for l in approved_logs if l.project})

        story.append(
            _meta_grid(
                [
                    ("Intern", intern_user.full_name),
                    ("Email", intern_user.email),
                    ("Internship", internship_title),
                    ("Department", department),
                    ("Supervisor", supervisor_name),
                    ("Projects", ", ".join(project_names) if project_names else "N/A"),
                    ("Approved Hours", f"{total_hours} hrs ({len(approved_logs)} entries)"),
                    ("Attendance", f"{att_pct}% ({present_cnt}P / {half_cnt}H / {absent_cnt}A / {leave_cnt}L)"),
                ],
                styles,
            )
        )
        story.append(Spacer(1, 8))

        if report_type == ReportType.ATTENDANCE.value:
            story.append(Paragraph("Attendance Log", styles["section"]))
            if att_records:
                att_rows = [["Date", "Status", "Check In", "Check Out", "Notes"]]
                for a in att_records:
                    att_rows.append(
                        [
                            a.attendance_date.isoformat(),
                            a.status.replace("_", " ").title(),
                            a.check_in.strftime("%H:%M") if a.check_in else "-",
                            a.check_out.strftime("%H:%M") if a.check_out else "-",
                            Paragraph(escape(a.notes or "-"), styles["cell"]),
                        ]
                    )
                story.append(_styled_table(att_rows, [28 * mm, 26 * mm, 24 * mm, 24 * mm, 72 * mm]))
            else:
                story.append(Paragraph("No attendance records found for this period.", styles["muted"]))
        else:
            story.append(Paragraph("Approved Activities & Worklogs", styles["section"]))
            if approved_logs:
                log_rows = [["Date", "Project / Task", "Hours", "Activity Description", "Supervisor Feedback"]]
                for l in approved_logs:
                    proj_task = l.project.name if l.project else "-"
                    if l.task:
                        proj_task += f"\n• {l.task.title}"
                    feedback_text = (
                        l.reviews[0].comment
                        if l.reviews and l.reviews[0].comment
                        else "Approved"
                    )
                    log_rows.append(
                        [
                            l.work_date.isoformat(),
                            Paragraph(escape(proj_task), styles["cell"]),
                            f"{l.hours_spent}h",
                            Paragraph(escape(l.description), styles["cell"]),
                            Paragraph(escape(feedback_text), styles["cell"]),
                        ]
                    )
                story.append(
                    _styled_table(log_rows, [23 * mm, 36 * mm, 14 * mm, 61 * mm, 40 * mm])
                )
            else:
                story.append(
                    Paragraph(
                        "No approved worklogs recorded for this period. Only supervisor-approved worklogs appear in verified reports.",
                        styles["muted"],
                    )
                )

            if report_type in (ReportType.WEEKLY.value, ReportType.MONTHLY.value, ReportType.DIARY.value):
                completed_tasks = (
                    db.scalars(
                        select(Task)
                        .options(joinedload(Task.project))
                        .where(
                            Task.assigned_to == intern_user.id,
                            Task.status == TaskStatus.COMPLETED.value,
                        )
                        .order_by(Task.updated_at.desc())
                    )
                    .unique()
                    .all()
                )
                story.append(Paragraph("Completed Tasks", styles["section"]))
                if completed_tasks:
                    t_rows = [["Task", "Project", "Priority", "Due Date"]]
                    for t in completed_tasks:
                        t_rows.append(
                            [
                                Paragraph(escape(t.title), styles["cell"]),
                                Paragraph(escape(t.project.name if t.project else "-"), styles["cell"]),
                                t.priority.title(),
                                t.due_date.isoformat() if t.due_date else "-",
                            ]
                        )
                    story.append(_styled_table(t_rows, [68 * mm, 52 * mm, 26 * mm, 28 * mm]))
                else:
                    story.append(Paragraph("No completed tasks recorded yet.", styles["muted"]))

    doc.build(
        story,
        canvasmaker=lambda *args, **kwargs: NumberedCanvas(
            *args, report_title=report_title, **kwargs
        ),
    )
    return output_path, filename
