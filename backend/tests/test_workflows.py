from datetime import date, timedelta

from fastapi.testclient import TestClient

from tests.conftest import auth_headers


def test_role_based_user_creation_and_permissions(client: TestClient, seeded_users):
    admin_hdr = auth_headers(client, "admin@test.io")
    sup1_hdr = auth_headers(client, "sup1@test.io")
    intern1_hdr = auth_headers(client, "intern1@test.io")

    # Intern & Supervisor cannot create users
    for hdr in (sup1_hdr, intern1_hdr):
        resp = client.post(
            "/api/v1/users",
            json={
                "full_name": "Unauthorized User",
                "email": "unauth@test.io",
                "password": "Password123!",
                "role": "intern",
            },
            headers=hdr,
        )
        assert resp.status_code == 403

    # Admin creates new intern
    create_resp = client.post(
        "/api/v1/users",
        json={
            "full_name": "Intern Three",
            "email": "intern3@test.io",
            "password": "Password123!",
            "role": "intern",
            "department": "Engineering",
        },
        headers=admin_hdr,
    )
    assert create_resp.status_code == 201
    assert create_resp.json()["role"] == "intern"


def test_end_to_end_worklog_review_and_pdf_workflow(client: TestClient, seeded_users):
    admin_hdr = auth_headers(client, "admin@test.io")
    sup1_hdr = auth_headers(client, "sup1@test.io")
    sup2_hdr = auth_headers(client, "sup2@test.io")
    intern1_hdr = auth_headers(client, "intern1@test.io")
    intern2_hdr = auth_headers(client, "intern2@test.io")

    sup1_id = str(seeded_users["sup1"].id)
    intern1_id = str(seeded_users["intern1"].id)
    intern2_id = str(seeded_users["intern2"].id)

    # 1. Admin creates project and assigns sup1 + intern1
    proj_resp = client.post(
        "/api/v1/projects",
        json={
            "name": "Employee Management System",
            "description": "Development of a web application for employee records and management.",
            "status": "active",
            "member_ids": [sup1_id, intern1_id],
        },
        headers=admin_hdr,
    )
    assert proj_resp.status_code == 201
    project_id = proj_resp.json()["id"]

    # 2. Supervisor 1 cannot assign task to Intern 2 (assigned to Supervisor 2)
    bad_task = client.post(
        "/api/v1/tasks",
        json={
            "project_id": project_id,
            "title": "Cross-supervisor task",
            "assigned_to": intern2_id,
            "priority": "medium",
        },
        headers=sup1_hdr,
    )
    assert bad_task.status_code == 403

    # 3. Supervisor 1 creates task for Intern 1
    task_resp = client.post(
        "/api/v1/tasks",
        json={
            "project_id": project_id,
            "title": "Build authentication module",
            "description": "Implement JWT auth and form validation",
            "assigned_to": intern1_id,
            "priority": "high",
            "due_date": (date.today() + timedelta(days=5)).isoformat(),
        },
        headers=sup1_hdr,
    )
    assert task_resp.status_code == 201
    task_id = task_resp.json()["id"]

    # 4. Intern 1 updates task status; Intern 2 cannot access Intern 1's task
    status_resp = client.patch(
        f"/api/v1/tasks/{task_id}/status",
        json={"status": "in_progress"},
        headers=intern1_hdr,
    )
    assert status_resp.status_code == 200
    assert status_resp.json()["status"] == "in_progress"

    forbidden_task = client.get(f"/api/v1/tasks/{task_id}", headers=intern2_hdr)
    assert forbidden_task.status_code == 403

    # 5. Intern 1 saves draft worklog, attaches a file, and submits
    wl_resp = client.post(
        "/api/v1/worklogs",
        json={
            "project_id": project_id,
            "task_id": task_id,
            "work_date": date.today().isoformat(),
            "hours_spent": "6.00",
            "description": "Implemented login interface and form validation.",
            "submit": False,
        },
        headers=intern1_hdr,
    )
    assert wl_resp.status_code == 201
    worklog_id = wl_resp.json()["id"]
    assert wl_resp.json()["status"] == "draft"

    # Upload attachment
    att_resp = client.post(
        f"/api/v1/worklogs/{worklog_id}/attachments",
        files={"file": ("notes.txt", b"Test screenshot note content", "text/plain")},
        headers=intern1_hdr,
    )
    assert att_resp.status_code == 201

    submit_resp = client.post(f"/api/v1/worklogs/{worklog_id}/submit", headers=intern1_hdr)
    assert submit_resp.status_code == 200
    assert submit_resp.json()["status"] == "submitted"

    # 6. Access control checks on worklog & review
    assert client.get(f"/api/v1/worklogs/{worklog_id}", headers=intern2_hdr).status_code == 403
    assert (
        client.post(
            f"/api/v1/worklogs/{worklog_id}/reviews",
            json={"action": "approved", "comment": "Self approve"},
            headers=intern1_hdr,
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/worklogs/{worklog_id}/reviews",
            json={"action": "approved", "comment": "Unrelated sup"},
            headers=sup2_hdr,
        ).status_code
        == 403
    )

    # 7. Supervisor 1 sees pending review, requests changes, intern revises & resubmits, supervisor approves
    pending = client.get("/api/v1/reviews/pending", headers=sup1_hdr)
    assert pending.status_code == 200
    assert any(item["id"] == worklog_id for item in pending.json()["items"])

    req_changes = client.post(
        f"/api/v1/worklogs/{worklog_id}/reviews",
        json={"action": "changes_requested", "comment": "Add details on validation rules."},
        headers=sup1_hdr,
    )
    assert req_changes.status_code == 201

    revise = client.patch(
        f"/api/v1/worklogs/{worklog_id}",
        json={"description": "Implemented login interface and Zod validation with error feedback."},
        headers=intern1_hdr,
    )
    assert revise.status_code == 200

    resubmit = client.post(f"/api/v1/worklogs/{worklog_id}/submit", headers=intern1_hdr)
    assert resubmit.status_code == 200

    versions = client.get(f"/api/v1/worklogs/{worklog_id}/versions", headers=intern1_hdr)
    assert versions.status_code == 200
    assert len(versions.json()) == 2

    approve = client.post(
        f"/api/v1/worklogs/{worklog_id}/reviews",
        json={"action": "approved", "comment": "Good implementation."},
        headers=sup1_hdr,
    )
    assert approve.status_code == 201

    # Approved worklog cannot be edited
    edit_approved = client.patch(
        f"/api/v1/worklogs/{worklog_id}",
        json={"description": "Trying to silently overwrite approved log"},
        headers=intern1_hdr,
    )
    assert edit_approved.status_code == 400

    # 8. Weekly PDF report generation & permission check
    gen_pdf = client.post(
        "/api/v1/reports/generate",
        json={"report_type": "weekly"},
        headers=intern1_hdr,
    )
    assert gen_pdf.status_code == 201
    report_id = gen_pdf.json()["id"]

    pdf_download = client.get(f"/api/v1/reports/{report_id}", headers=intern1_hdr)
    assert pdf_download.status_code == 200
    assert pdf_download.headers["content-type"] == "application/pdf"
    assert pdf_download.content.startswith(b"%PDF-")

    # Intern 2 cannot download Intern 1's report
    forbidden_pdf = client.get(f"/api/v1/reports/{report_id}", headers=intern2_hdr)
    assert forbidden_pdf.status_code == 403

    # 9. Dashboard analytics return real DB counts
    dash_intern = client.get("/api/v1/analytics/dashboard", headers=intern1_hdr)
    assert dash_intern.status_code == 200
    assert dash_intern.json()["stats"]["logged_hours"] == 6.0

    # 10. Draft worklog deletion succeeds; approved worklog deletion is rejected
    assert client.delete(f"/api/v1/worklogs/{worklog_id}", headers=intern1_hdr).status_code == 400
    draft_resp = client.post(
        "/api/v1/worklogs",
        json={
            "project_id": project_id,
            "work_date": (date.today() - timedelta(days=2)).isoformat(),
            "hours_spent": "2.00",
            "description": "Temporary draft to delete.",
            "submit": False,
        },
        headers=intern1_hdr,
    )
    assert draft_resp.status_code == 201
    draft_id = draft_resp.json()["id"]
    assert client.delete(f"/api/v1/worklogs/{draft_id}", headers=intern1_hdr).status_code == 200


def test_attendance_duplicate_and_leave_workflow(client: TestClient, seeded_users):
    intern1_hdr = auth_headers(client, "intern1@test.io")
    sup1_hdr = auth_headers(client, "sup1@test.io")
    sup2_hdr = auth_headers(client, "sup2@test.io")
    today_str = date.today().isoformat()

    # Mark attendance
    att1 = client.post(
        "/api/v1/attendance",
        json={
            "attendance_date": today_str,
            "status": "present",
            "check_in": "09:30:00",
            "check_out": "18:00:00",
        },
        headers=intern1_hdr,
    )
    assert att1.status_code == 201

    # Duplicate attendance same day must fail with 409
    att_dup = client.post(
        "/api/v1/attendance",
        json={"attendance_date": today_str, "status": "present"},
        headers=intern1_hdr,
    )
    assert att_dup.status_code == 409

    # Submit leave request
    leave_resp = client.post(
        "/api/v1/leave-requests",
        json={
            "start_date": (date.today() + timedelta(days=3)).isoformat(),
            "end_date": (date.today() + timedelta(days=4)).isoformat(),
            "reason": "Family medical appointment",
        },
        headers=intern1_hdr,
    )
    assert leave_resp.status_code == 201
    leave_id = leave_resp.json()["id"]

    # Unrelated supervisor blocked
    assert (
        client.patch(
            f"/api/v1/leave-requests/{leave_id}",
            json={"status": "approved"},
            headers=sup2_hdr,
        ).status_code
        == 403
    )

    # Assigned supervisor approves
    approved = client.patch(
        f"/api/v1/leave-requests/{leave_id}",
        json={"status": "approved", "review_comment": "Approved, take care."},
        headers=sup1_hdr,
    )
    assert approved.status_code == 200
    assert approved.json()["status"] == "approved"
