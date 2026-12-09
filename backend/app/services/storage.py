import re
import uuid
from pathlib import Path
from typing import Tuple

import cloudinary
import cloudinary.uploader
from fastapi import HTTPException, UploadFile, status

from app.core.config import get_settings

ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".pdf", ".doc", ".docx", ".txt", ".md"}
ALLOWED_CONTENT_TYPES = {
    "image/png",
    "image/jpeg",
    "image/webp",
    "image/gif",
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "text/plain",
    "text/markdown",
}


def _sanitize_filename(filename: str) -> str:
    base = Path(filename or "attachment").name
    clean = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    return clean[:120] or "attachment"


async def save_uploaded_file(file: UploadFile, subfolder: str = "worklogs") -> Tuple[str, str, str, int]:
    """Validate and store an uploaded file to Cloudinary (if configured) or local disk."""
    settings = get_settings()
    safe_name = _sanitize_filename(file.filename or "file")
    ext = Path(safe_name).suffix.lower()
    content_type = (file.content_type or "application/octet-stream").lower()

    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File extension '{ext or 'none'}' is not permitted.",
        )

    if content_type not in ALLOWED_CONTENT_TYPES and content_type != "application/octet-stream":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File content type '{content_type}' is not permitted.",
        )

    data = await file.read()
    size = len(data)
    if size == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if size > settings.MAX_UPLOAD_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File exceeds maximum allowed size of 10 MB.",
        )

    if settings.cloudinary_enabled:
        cloudinary.config(
            cloud_name=settings.CLOUDINARY_CLOUD_NAME,
            api_key=settings.CLOUDINARY_API_KEY,
            api_secret=settings.CLOUDINARY_API_SECRET,
            secure=True,
        )
        result = cloudinary.uploader.upload(
            data,
            folder=f"worklog/{subfolder}",
            resource_type="auto",
            public_id=f"{uuid.uuid4().hex}_{Path(safe_name).stem}",
        )
        return result["secure_url"], safe_name, content_type, size

    target_dir = settings.upload_path / subfolder
    target_dir.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}_{safe_name}"
    target_path = target_dir / stored_name
    target_path.write_bytes(data)
    return f"/uploads/{subfolder}/{stored_name}", safe_name, content_type, size
