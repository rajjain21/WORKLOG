import uuid
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.attendance import Attendance, LeaveRequest
from app.models.enums import (
    AttendanceStatus,
    InternshipCompletionStatus,
    InternshipStatus,
    LeaveStatus,
    ProjectStatus,
    ReportType,
    ReviewAction,
    TaskPriority,
    TaskStatus,
    UserRole,
    WorklogStatus,
)
from app.models.internship import Internship
from app.models.project import Project, ProjectMember
from app.models.system import AuditLog, GeneratedReport, Notification
from app.models.task import Task, TaskComment
from app.models.user import User
from app.models.worklog import (
    Worklog,
    WorklogAttachment,
    WorklogReview,
    WorklogVersion,
)
from app.services.reports import generate_pdf_report


def _get_or_create_user(
    db: Session,
    *,
    full_name: str,
    email: str,
    password: str,
    role: str,
    department: str,
    bio: str,
    phone: str | None = None,
) -> User:
    existing = db.scalar(select(User).where(User.email == email.lower()))
    if existing:
        return existing
    user = User(
        full_name=full_name,
        email=email.lower(),
        password_hash=hash_password(password),
        role=role,
        department=department,
        phone=phone,
        bio=bio,
        is_active=True,
    )
    db.add(user)
    db.flush()
    return user


def _get_or_create_internship(
    db: Session,
    *,
    intern: User,
    supervisor: User,
    department: str,
    title: str,
    start_date: date,
    end_date: date,
    status: str,
    completion_status: str,
) -> Internship:
    existing = db.scalar(
        select(Internship).where(
            Internship.intern_id == intern.id,
            Internship.internship_title == title,
        )
    )
    if existing:
        return existing
    record = Internship(
        intern_id=intern.id,
        supervisor_id=supervisor.id,
        department=department,
        internship_title=title,
        start_date=start_date,
        end_date=end_date,
        status=status,
        completion_status=completion_status,
    )
    db.add(record)
    db.flush()
    return record


def _get_or_create_project(
    db: Session,
    *,
    name: str,
    description: str,
    created_by: User,
    start_date: date,
    end_date: date,
    status: str,
    members: list[User],
) -> Project:
    project = db.scalar(select(Project).where(Project.name == name))
    if not project:
        project = Project(
            name=name,
            description=description,
            created_by=created_by.id,
            start_date=start_date,
            end_date=end_date,
            status=status,
        )
        db.add(project)
        db.flush()

    for member in members:
        exists = db.scalar(
            select(ProjectMember).where(
                ProjectMember.project_id == project.id,
                ProjectMember.user_id == member.id,
            )
        )
        if not exists:
            db.add(ProjectMember(project_id=project.id, user_id=member.id))
    db.flush()
    return project


def _get_or_create_task(
    db: Session,
    *,
    project: Project,
    title: str,
    description: str,
    assignee: User,
    creator: User,
    priority: str,
    status: str,
    start_date: date,
    due_date: date,
) -> Task:
    task = db.scalar(
        select(Task).where(Task.project_id == project.id, Task.title == title)
    )
    if task:
        return task
    task = Task(
        project_id=project.id,
        title=title,
        description=description,
        assigned_to=assignee.id,
        created_by=creator.id,
        priority=priority,
        status=status,
        start_date=start_date,
        due_date=due_date,
    )
    db.add(task)
    db.flush()
    return task


def _ensure_worklog(
    db: Session,
    *,
    user: User,
    internship: Internship,
    project: Project,
    task: Task | None,
    work_date: date,
    hours_spent: Decimal,
    description: str,
    blockers: str | None,
    status: str,
) -> tuple[Worklog, bool]:
    existing = db.scalar(
        select(Worklog).where(
            Worklog.user_id == user.id,
            Worklog.work_date == work_date,
            Worklog.project_id == project.id,
        )
    )
    if existing:
        return existing, False

    wl = Worklog(
        user_id=user.id,
        internship_id=internship.id,
        project_id=project.id,
        task_id=task.id if task else None,
        work_date=work_date,
        hours_spent=hours_spent,
        description=description,
        blockers=blockers,
        status=status,
        submitted_at=(
            datetime.now(timezone.utc)
            if status != WorklogStatus.DRAFT.value
            else None
        ),
    )
    db.add(wl)
    db.flush()
    return wl, True


def _ensure_attendance(
    db: Session,
    *,
    user: User,
    attendance_date: date,
    status: str,
    check_in: time | None,
    check_out: time | None,
    notes: str | None,
) -> None:
    existing = db.scalar(
        select(Attendance).where(
            Attendance.user_id == user.id,
            Attendance.attendance_date == attendance_date,
        )
    )
    if existing:
        return
    db.add(
        Attendance(
            user_id=user.id,
            attendance_date=attendance_date,
            status=status,
            check_in=check_in,
            check_out=check_out,
            notes=notes,
        )
    )


def seed_database(db: Session, include_demo_data: bool = True) -> None:
    settings = get_settings()

    admin = _get_or_create_user(
        db,
        full_name=settings.SEED_ADMIN_NAME,
        email=settings.SEED_ADMIN_EMAIL,
        password=settings.SEED_ADMIN_PASSWORD,
        role=UserRole.ADMIN.value,
        department="Operations",
        bio="Workspace administrator overseeing internship cohorts and compliance.",
    )

    if not include_demo_data:
        db.commit()
        return

    sup_maya = _get_or_create_user(
        db,
        full_name="Maya Lin",
        email="supervisor@worklog.io",
        password="Supervisor@123!",
        role=UserRole.SUPERVISOR.value,
        department="Engineering",
        phone="+1-555-0142",
        bio="Engineering Lead supervising full-stack and frontend internship cohorts.",
    )
    sup_vikram = _get_or_create_user(
        db,
        full_name="Vikram Rao",
        email="vikram@worklog.io",
        password="Supervisor@123!",
        role=UserRole.SUPERVISOR.value,
        department="Data & QA",
        phone="+1-555-0198",
        bio="Platform & Quality Engineering Manager mentoring data/QA interns.",
    )

    intern_raj = _get_or_create_user(
        db,
        full_name="Raj Patel",
        email="raj@worklog.io",
        password="Intern@123!",
        role=UserRole.INTERN.value,
        department="Engineering",
        phone="+1-555-0111",
        bio="Full-Stack Engineering Intern building React + FastAPI features.",
    )
    intern_ananya = _get_or_create_user(
        db,
        full_name="Ananya Sharma",
        email="ananya@worklog.io",
        password="Intern@123!",
        role=UserRole.INTERN.value,
        department="Product Design",
        phone="+1-555-0124",
        bio="Frontend & UI Systems Intern focused on component accessibility.",
    )
    intern_kabir = _get_or_create_user(
        db,
        full_name="Kabir Mehta",
        email="kabir@worklog.io",
        password="Intern@123!",
        role=UserRole.INTERN.value,
        department="Data & QA",
        phone="+1-555-0177",
        bio="QA & Analytics Intern automating integration suites and reporting.",
    )

    today = date.today()

    # Historical completed internship + active internships
    _get_or_create_internship(
        db,
        intern=intern_raj,
        supervisor=sup_maya,
        department="Engineering",
        title="Summer Backend Foundations Intern",
        start_date=today - timedelta(days=180),
        end_date=today - timedelta(days=90),
        status=InternshipStatus.COMPLETED.value,
        completion_status=InternshipCompletionStatus.COMPLETED.value,
    )
    int_raj = _get_or_create_internship(
        db,
        intern=intern_raj,
        supervisor=sup_maya,
        department="Engineering",
        title="Full-Stack Software Engineering Intern",
        start_date=today - timedelta(days=30),
        end_date=today + timedelta(days=60),
        status=InternshipStatus.ACTIVE.value,
        completion_status=InternshipCompletionStatus.IN_PROGRESS.value,
    )
    int_ananya = _get_or_create_internship(
        db,
        intern=intern_ananya,
        supervisor=sup_maya,
        department="Product Design",
        title="Frontend & UI Engineering Intern",
        start_date=today - timedelta(days=25),
        end_date=today + timedelta(days=65),
        status=InternshipStatus.ACTIVE.value,
        completion_status=InternshipCompletionStatus.IN_PROGRESS.value,
    )
    int_kabir = _get_or_create_internship(
        db,
        intern=intern_kabir,
        supervisor=sup_vikram,
        department="Data & QA",
        title="Quality Assurance & Analytics Intern",
        start_date=today - timedelta(days=20),
        end_date=today + timedelta(days=70),
        status=InternshipStatus.ACTIVE.value,
        completion_status=InternshipCompletionStatus.IN_PROGRESS.value,
    )

    # Projects
    proj_ems = _get_or_create_project(
        db,
        name="Employee Management System",
        description="Development of a web application for employee records, attendance and management.",
        created_by=admin,
        start_date=today - timedelta(days=28),
        end_date=today + timedelta(days=45),
        status=ProjectStatus.ACTIVE.value,
        members=[sup_maya, intern_raj, intern_ananya],
    )
    proj_portal = _get_or_create_project(
        db,
        name="Customer Support Portal",
        description="Self-service ticket intake, SLA dashboard, and knowledge-base search interface.",
        created_by=sup_maya,
        start_date=today - timedelta(days=18),
        end_date=today + timedelta(days=50),
        status=ProjectStatus.ACTIVE.value,
        members=[sup_maya, intern_raj, intern_ananya],
    )
    proj_qa = _get_or_create_project(
        db,
        name="Automated QA & Reporting Pipeline",
        description="End-to-end API regression checks, attendance metrics aggregation, and PDF audit exports.",
        created_by=admin,
        start_date=today - timedelta(days=22),
        end_date=today + timedelta(days=35),
        status=ProjectStatus.ACTIVE.value,
        members=[sup_vikram, intern_kabir],
    )

    # Tasks across all 5 statuses & 4 priorities
    t_login = _get_or_create_task(
        db,
        project=proj_ems,
        title="Implement login interface and form validation",
        description="Build accessible login UI with Zod validation and JWT memory session.",
        assignee=intern_raj,
        creator=sup_maya,
        priority=TaskPriority.HIGH.value,
        status=TaskStatus.COMPLETED.value,
        start_date=today - timedelta(days=14),
        due_date=today - timedelta(days=4),
    )
    t_att = _get_or_create_task(
        db,
        project=proj_ems,
        title="Build employee attendance calendar view",
        description="Create monthly attendance grid with present, half-day, and leave badges.",
        assignee=intern_raj,
        creator=sup_maya,
        priority=TaskPriority.MEDIUM.value,
        status=TaskStatus.IN_PROGRESS.value,
        start_date=today - timedelta(days=4),
        due_date=today + timedelta(days=5),
    )
    t_leave_api = _get_or_create_task(
        db,
        project=proj_ems,
        title="Add leave attachment upload validation",
        description="Verify file sizes and MIME checks on supporting medical/exam certificates.",
        assignee=intern_raj,
        creator=sup_maya,
        priority=TaskPriority.URGENT.value,
        status=TaskStatus.BLOCKED.value,
        start_date=today - timedelta(days=6),
        due_date=today - timedelta(days=1),  # Overdue demo task
    )
    t_ui_lib = _get_or_create_task(
        db,
        project=proj_ems,
        title="Design onboarding component library",
        description="Standardize cards, tables, status badges, and form states across the portal.",
        assignee=intern_ananya,
        creator=sup_maya,
        priority=TaskPriority.MEDIUM.value,
        status=TaskStatus.IN_REVIEW.value,
        start_date=today - timedelta(days=8),
        due_date=today + timedelta(days=3),
    )
    t_kb_search = _get_or_create_task(
        db,
        project=proj_portal,
        title="Implement ticket search and priority filter",
        description="Wire debounced search input and status/priority dropdown filters.",
        assignee=intern_raj,
        creator=sup_maya,
        priority=TaskPriority.LOW.value,
        status=TaskStatus.TODO.value,
        start_date=today,
        due_date=today + timedelta(days=9),
    )
    t_sla_cards = _get_or_create_task(
        db,
        project=proj_portal,
        title="Create SLA analytics chart widgets",
        description="Build responsive bar and pie charts with Recharts for support KPIs.",
        assignee=intern_ananya,
        creator=sup_maya,
        priority=TaskPriority.HIGH.value,
        status=TaskStatus.COMPLETED.value,
        start_date=today - timedelta(days=12),
        due_date=today - timedelta(days=2),
    )
    t_qa_suite = _get_or_create_task(
        db,
        project=proj_qa,
        title="Write boundary tests for daily worklog hours",
        description="Verify 0, negative, >16h single entry, and >24h daily cap checks.",
        assignee=intern_kabir,
        creator=sup_vikram,
        priority=TaskPriority.HIGH.value,
        status=TaskStatus.COMPLETED.value,
        start_date=today - timedelta(days=10),
        due_date=today - timedelta(days=3),
    )
    t_qa_pdf = _get_or_create_task(
        db,
        project=proj_qa,
        title="Validate ReportLab weekly diary formatting",
        description="Ensure multi-page tables wrap cleanly and exclude draft/rejected logs.",
        assignee=intern_kabir,
        creator=sup_vikram,
        priority=TaskPriority.MEDIUM.value,
        status=TaskStatus.IN_PROGRESS.value,
        start_date=today - timedelta(days=3),
        due_date=today + timedelta(days=6),
    )

    # Task comments
    existing_comment = db.scalar(select(TaskComment).where(TaskComment.task_id == t_att.id))
    if not existing_comment:
        db.add_all(
            [
                TaskComment(
                    task_id=t_att.id,
                    author_id=sup_maya.id,
                    content="Make sure weekends and half-day badges remain legible on 375px mobile screens.",
                ),
                TaskComment(
                    task_id=t_att.id,
                    author_id=intern_raj.id,
                    content="Added compact status dots and tested the monthly grid—finishing summary cards next.",
                ),
                TaskComment(
                    task_id=t_leave_api.id,
                    author_id=intern_raj.id,
                    content="Waiting on confirmation whether .docx files should be permitted for leave proofs.",
                ),
            ]
        )

    # Sample local attachment files for demo worklogs
    worklog_upload_dir = settings.upload_path / "worklogs"
    worklog_upload_dir.mkdir(parents=True, exist_ok=True)
    sample_note_path = worklog_upload_dir / "demo_login_validation_notes.txt"
    if not sample_note_path.exists():
        sample_note_path.write_text(
            "Worklog Attachment: Login Interface & Zod Validation\n"
            "- Implemented email + password schema validation\n"
            "- Verified HttpOnly refresh token flow and 401 retry lock\n",
            encoding="utf-8",
        )
    sample_qa_path = worklog_upload_dir / "demo_attendance_calendar_spec.md"
    if not sample_qa_path.exists():
        sample_qa_path.write_text(
            "# Attendance Calendar Verification\n\n"
            "- Verified unique constraint on (user_id, attendance_date)\n"
            "- Confirmed attendance percentage calculation: (present + 0.5 * half_day) / total\n",
            encoding="utf-8",
        )

    # Rich worklogs across past 7 days & all statuses
    raj_logs = [
        (
            today - timedelta(days=6),
            proj_ems,
            t_login,
            Decimal("6.50"),
            "Set up React Router protected routes, Axios silent refresh interceptor, and AuthContext session hydration.",
            None,
            WorklogStatus.APPROVED.value,
            "Clean architecture and good separation between memory token state and HttpOnly cookie refresh.",
        ),
        (
            today - timedelta(days=5),
            proj_ems,
            t_login,
            Decimal("6.00"),
            "Implemented login interface and form validation with Zod and React Hook Form error states.",
            None,
            WorklogStatus.APPROVED.value,
            "Good implementation. Improve mobile responsiveness before the next submission.",
        ),
        (
            today - timedelta(days=4),
            proj_ems,
            t_att,
            Decimal("7.00"),
            "Created attendance REST endpoints with unique user-date constraint and summary percentage calculation.",
            None,
            WorklogStatus.APPROVED.value,
            "Verified duplicate-date 409 handling works cleanly.",
        ),
        (
            today - timedelta(days=3),
            proj_portal,
            t_kb_search,
            Decimal("5.00"),
            "Drafted initial search bar and priority filter wiring for the Customer Support Portal.",
            "Need clarification on whether archived tickets appear in default search results.",
            WorklogStatus.CHANGES_REQUESTED.value,
            "Please clarify which API endpoints were integrated and include screenshots or test results.",
        ),
        (
            today - timedelta(days=1),
            proj_ems,
            t_att,
            Decimal("5.50"),
            "Built responsive monthly attendance calendar grid and integrated summary KPI cards.",
            "Checking final timezone alignment for check-in/check-out labels.",
            WorklogStatus.SUBMITTED.value,
            None,
        ),
        (
            today,
            proj_portal,
            t_kb_search,
            Decimal("3.00"),
            "In progress: adding debounced query parameters and loading skeletons to ticket filter table.",
            None,
            WorklogStatus.DRAFT.value,
            None,
        ),
    ]

    for idx, (w_date, proj, task, hrs, desc, blockers, w_status, review_note) in enumerate(raj_logs):
        wl, created = _ensure_worklog(
            db,
            user=intern_raj,
            internship=int_raj,
            project=proj,
            task=task,
            work_date=w_date,
            hours_spent=hrs,
            description=desc,
            blockers=blockers,
            status=w_status,
        )
        if created:
            if w_status != WorklogStatus.DRAFT.value:
                db.add(
                    WorklogVersion(
                        worklog_id=wl.id,
                        version_number=1,
                        content_snapshot={
                            "project_id": str(proj.id),
                            "task_id": str(task.id) if task else None,
                            "work_date": w_date.isoformat(),
                            "hours_spent": str(hrs),
                            "description": desc,
                            "blockers": blockers,
                            "status": w_status,
                        },
                    )
                )
            if idx == 1:
                db.add(
                    WorklogAttachment(
                        worklog_id=wl.id,
                        uploaded_by=intern_raj.id,
                        file_url="/uploads/worklogs/demo_login_validation_notes.txt",
                        file_name="demo_login_validation_notes.txt",
                        file_type="text/plain",
                        file_size=sample_note_path.stat().st_size,
                    )
                )
            if idx == 4:
                db.add(
                    WorklogAttachment(
                        worklog_id=wl.id,
                        uploaded_by=intern_raj.id,
                        file_url="/uploads/worklogs/demo_attendance_calendar_spec.md",
                        file_name="demo_attendance_calendar_spec.md",
                        file_type="text/markdown",
                        file_size=sample_qa_path.stat().st_size,
                    )
                )
            if review_note:
                action = (
                    ReviewAction.APPROVED.value
                    if w_status == WorklogStatus.APPROVED.value
                    else ReviewAction.CHANGES_REQUESTED.value
                )
                db.add(
                    WorklogReview(
                        worklog_id=wl.id,
                        reviewer_id=sup_maya.id,
                        action=action,
                        comment=review_note,
                    )
                )

    # Ananya & Kabir worklogs (approved + pending)
    ananya_logs = [
        (
            today - timedelta(days=4),
            proj_ems,
            t_ui_lib,
            Decimal("6.00"),
            "Designed reusable StatusBadge, StatCard, and Modal components with Tailwind v4 tokens.",
            None,
            WorklogStatus.APPROVED.value,
            "Great visual consistency across badges and cards.",
        ),
        (
            today - timedelta(days=2),
            proj_portal,
            t_sla_cards,
            Decimal("6.50"),
            "Implemented Recharts bar charts for SLA resolution times and tested mobile container sizing.",
            None,
            WorklogStatus.APPROVED.value,
            "Approved. Clean responsive chart layout.",
        ),
        (
            today - timedelta(days=1),
            proj_ems,
            t_ui_lib,
            Decimal("5.00"),
            "Refined empty states, loading spinners, and sidebar active states for tablet viewports.",
            None,
            WorklogStatus.SUBMITTED.value,
            None,
        ),
    ]
    for w_date, proj, task, hrs, desc, blockers, w_status, review_note in ananya_logs:
        wl, created = _ensure_worklog(
            db,
            user=intern_ananya,
            internship=int_ananya,
            project=proj,
            task=task,
            work_date=w_date,
            hours_spent=hrs,
            description=desc,
            blockers=blockers,
            status=w_status,
        )
        if created and review_note:
            db.add(
                WorklogReview(
                    worklog_id=wl.id,
                    reviewer_id=sup_maya.id,
                    action=ReviewAction.APPROVED.value,
                    comment=review_note,
                )
            )

    kabir_logs = [
        (
            today - timedelta(days=3),
            proj_qa,
            t_qa_suite,
            Decimal("7.00"),
            "Added Pytest integration tests covering Argon2 password changes, role guards, and 24h daily caps.",
            None,
            WorklogStatus.APPROVED.value,
            "Thorough negative-path coverage.",
        ),
        (
            today - timedelta(days=1),
            proj_qa,
            t_qa_pdf,
            Decimal("6.00"),
            "Audited ReportLab weekly and internship diary PDF tables for long-text wrapping and page footers.",
            None,
            WorklogStatus.SUBMITTED.value,
            None,
        ),
    ]
    for w_date, proj, task, hrs, desc, blockers, w_status, review_note in kabir_logs:
        wl, created = _ensure_worklog(
            db,
            user=intern_kabir,
            internship=int_kabir,
            project=proj,
            task=task,
            work_date=w_date,
            hours_spent=hrs,
            description=desc,
            blockers=blockers,
            status=w_status,
        )
        if created and review_note:
            db.add(
                WorklogReview(
                    worklog_id=wl.id,
                    reviewer_id=sup_vikram.id,
                    action=ReviewAction.APPROVED.value,
                    comment=review_note,
                )
            )

    # Attendance records across multiple statuses for rich calendar & pie chart
    raj_att = [
        (1, AttendanceStatus.PRESENT.value, time(9, 25), time(18, 5), "Sprint review & PR fixes"),
        (2, AttendanceStatus.PRESENT.value, time(9, 30), time(18, 0), "Regular working day"),
        (3, AttendanceStatus.HALF_DAY.value, time(9, 30), time(13, 45), "Afternoon college lab"),
        (4, AttendanceStatus.PRESENT.value, time(9, 15), time(17, 55), "Attendance API implementation"),
        (5, AttendanceStatus.PRESENT.value, time(9, 30), time(18, 10), "Auth UI & validation"),
        (6, AttendanceStatus.LEAVE.value, None, None, "Approved personal leave"),
    ]
    for offset, st, cin, cout, note in raj_att:
        _ensure_attendance(
            db,
            user=intern_raj,
            attendance_date=today - timedelta(days=offset),
            status=st,
            check_in=cin,
            check_out=cout,
            notes=note,
        )

    for offset, st, note in [
        (1, AttendanceStatus.PRESENT.value, "UI review session"),
        (2, AttendanceStatus.PRESENT.value, "Charts & dashboard polish"),
        (3, AttendanceStatus.ABSENT.value, "Unplanned sick day"),
    ]:
        _ensure_attendance(
            db,
            user=intern_ananya,
            attendance_date=today - timedelta(days=offset),
            status=st,
            check_in=time(9, 40) if st == AttendanceStatus.PRESENT.value else None,
            check_out=time(18, 0) if st == AttendanceStatus.PRESENT.value else None,
            notes=note,
        )

    for offset in range(1, 5):
        _ensure_attendance(
            db,
            user=intern_kabir,
            attendance_date=today - timedelta(days=offset),
            status=AttendanceStatus.PRESENT.value,
            check_in=time(10, 0),
            check_out=time(18, 30),
            notes="QA & PDF pipeline testing",
        )

    # Leave requests (pending, approved, rejected)
    existing_leaves = db.scalars(select(LeaveRequest)).all()
    if len(existing_leaves) < 3:
        if not any(l.user_id == intern_ananya.id and l.status == LeaveStatus.PENDING.value for l in existing_leaves):
            db.add(
                LeaveRequest(
                    user_id=intern_ananya.id,
                    start_date=today + timedelta(days=7),
                    end_date=today + timedelta(days=8),
                    reason="University semester examination",
                    status=LeaveStatus.PENDING.value,
                )
            )
        if not any(l.user_id == intern_raj.id and l.status == LeaveStatus.APPROVED.value for l in existing_leaves):
            db.add(
                LeaveRequest(
                    user_id=intern_raj.id,
                    start_date=today - timedelta(days=6),
                    end_date=today - timedelta(days=6),
                    reason="Family medical appointment",
                    status=LeaveStatus.APPROVED.value,
                    reviewed_by=sup_maya.id,
                    review_comment="Approved. Please update your worklog hours when back.",
                )
            )
        if not any(l.user_id == intern_kabir.id and l.status == LeaveStatus.PENDING.value for l in existing_leaves):
            db.add(
                LeaveRequest(
                    user_id=intern_kabir.id,
                    start_date=today + timedelta(days=10),
                    end_date=today + timedelta(days=11),
                    reason="Attending college technical symposium",
                    status=LeaveStatus.PENDING.value,
                )
            )

    # Notifications across roles
    if not db.scalar(select(Notification).where(Notification.recipient_id == sup_maya.id)):
        db.add_all(
            [
                Notification(
                    recipient_id=sup_maya.id,
                    title="Worklogs Pending Review",
                    message="Raj Patel and Ananya Sharma have new daily worklogs awaiting your review.",
                    type="worklog_submitted",
                    link="/supervisor/reviews",
                ),
                Notification(
                    recipient_id=sup_maya.id,
                    title="Pending Leave Application",
                    message="Ananya Sharma requested leave for university semester examinations.",
                    type="leave_requested",
                    link="/supervisor/leave",
                ),
            ]
        )
    if not db.scalar(
        select(Notification).where(
            Notification.recipient_id == intern_raj.id,
            Notification.type == "worklog_changes_requested",
        )
    ):
        db.add(
            Notification(
                recipient_id=intern_raj.id,
                title="Worklog Changes Requested",
                message="Maya Lin requested revisions on your Customer Support Portal worklog.",
                type="worklog_changes_requested",
                link="/intern/feedback",
            )
        )
    if not db.scalar(select(Notification).where(Notification.recipient_id == admin.id)):
        db.add(
            Notification(
                recipient_id=admin.id,
                title="Cohort Activity Summary Ready",
                message="3 active projects and 3 active interns are currently logging daily progress.",
                type="system_info",
                link="/admin/reports",
            )
        )

    # Audit log baseline entries so Admin Dashboard activity feed is populated
    if not db.scalar(select(AuditLog)):
        db.add_all(
            [
                AuditLog(
                    actor_id=admin.id,
                    action="project.created",
                    entity_type="project",
                    entity_id=str(proj_ems.id),
                    details={"name": proj_ems.name},
                ),
                AuditLog(
                    actor_id=sup_maya.id,
                    action="task.created",
                    entity_type="task",
                    entity_id=str(t_att.id),
                    details={"title": t_att.title},
                ),
                AuditLog(
                    actor_id=sup_maya.id,
                    action="worklog.approved",
                    entity_type="worklog",
                    entity_id=str(t_login.id),
                    details={"intern": intern_raj.full_name},
                ),
                AuditLog(
                    actor_id=sup_vikram.id,
                    action="worklog.approved",
                    entity_type="worklog",
                    entity_id=str(t_qa_suite.id),
                    details={"intern": intern_kabir.full_name},
                ),
            ]
        )

    db.flush()

    # Pre-generate sample Weekly & Diary PDF reports for Raj if none exist
    existing_reports = db.scalars(select(GeneratedReport)).all()
    if not existing_reports:
        for r_type, p_start in [
            (ReportType.WEEKLY.value, today - timedelta(days=6)),
            (ReportType.DIARY.value, today - timedelta(days=30)),
        ]:
            _, fname = generate_pdf_report(
                db=db,
                report_type=r_type,
                requested_by=intern_raj,
                subject_intern=intern_raj,
                project=None,
                period_start=p_start,
                period_end=today,
            )
            rep_id = uuid.uuid4()
            db.add(
                GeneratedReport(
                    id=rep_id,
                    user_id=intern_raj.id,
                    subject_user_id=intern_raj.id,
                    project_id=None,
                    report_type=r_type,
                    period_start=p_start,
                    period_end=today,
                    file_url=f"/api/v1/reports/{rep_id}",
                    file_name=fname,
                )
            )

    db.commit()


if __name__ == "__main__":
    with SessionLocal() as session:
        seed_database(session, include_demo_data=True)
        print("Database seeded successfully with comprehensive demo data.")
