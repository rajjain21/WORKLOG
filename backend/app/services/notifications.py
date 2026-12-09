from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.system import Notification


def create_notification(
    db: Session,
    recipient_id: UUID,
    title: str,
    message: str,
    notif_type: str,
    link: Optional[str] = None,
) -> Notification:
    notif = Notification(
        recipient_id=recipient_id,
        title=title,
        message=message,
        type=notif_type,
        link=link,
    )
    db.add(notif)
    return notif
