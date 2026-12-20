from __future__ import annotations

import hashlib
import mimetypes
import os
import re
from pathlib import Path
from typing import Optional
from urllib.parse import urlparse

import httpx
from supabase import Client, create_client

from models import RawTest

BUCKET_NAME = "toeic-media"


def _get_supabase_admin() -> Client:
    supabase_url = os.getenv("SUPABASE_URL", "").strip()
    service_role_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not supabase_url or not service_role_key:
        raise RuntimeError(
            "Thiếu biến môi trường SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY."
        )
    return create_client(supabase_url, service_role_key)


def _sanitize_filename(name: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9._-]", "_", name).strip("._")
    return cleaned or "media_file"


def _guess_extension(content_type: Optional[str], fallback: str = ".bin") -> str:
    if not content_type:
        return fallback
    mime = content_type.split(";")[0].strip().lower()
    mapping = {
        "audio/mpeg": ".mp3",
        "audio/mp3": ".mp3",
        "audio/wav": ".wav",
        "audio/ogg": ".ogg",
        "image/jpeg": ".jpg",
        "image/jpg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp",
        "image/gif": ".gif",
    }
    if mime in mapping:
        return mapping[mime]
    ext = mimetypes.guess_extension(mime)
    return ext or fallback


def _load_media_bytes(media_source: str) -> tuple[bytes, str, str]:
    """Load bytes from local file path or remote HTTP(S) URL.

    Returns: (data_bytes, content_type, inferred_filename)
    """
    if media_source.startswith(("http://", "https://")):
        with httpx.Client(follow_redirects=True, timeout=30.0) as client:
            resp = client.get(media_source)
            resp.raise_for_status()
            data = resp.content
            content_type = resp.headers.get("content-type", "").split(";")[0].strip()

        parsed = urlparse(media_source)
        base = Path(parsed.path).name
        if not content_type:
            guessed, _ = mimetypes.guess_type(base)
            content_type = guessed or "application/octet-stream"

        ext = Path(base).suffix or _guess_extension(content_type)
        if not base or "." not in base:
            digest = hashlib.sha1(media_source.encode("utf-8")).hexdigest()[:12]
            inferred_name = f"media_{digest}{ext}"
        else:
            inferred_name = _sanitize_filename(base)
        return data, content_type, inferred_name

    local_path = Path(media_source)
    if not local_path.is_file():
        raise FileNotFoundError(f"Không tìm thấy file media cục bộ: {media_source}")

    data = local_path.read_bytes()
    guessed_type, _ = mimetypes.guess_type(str(local_path))
    content_type = guessed_type or "application/octet-stream"
    return data, content_type, _sanitize_filename(local_path.name)


def upload_media(
    media_source: Optional[str],
    source_id: str,
    filename: Optional[str] = None,
    supabase: Optional[Client] = None,
) -> Optional[str]:
    """Download/read media and upload to Supabase Storage bucket `toeic-media`.

    Path format: `tests/{source_id}/{filename}`.
    Returns public URL, or None if `media_source` is None/empty.
    """
    if not media_source or not media_source.strip():
        return None

    media_source = media_source.strip()

    # Skip re-upload if already hosted in our Supabase bucket
    supabase_url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    if supabase_url and media_source.startswith(
        f"{supabase_url}/storage/v1/object/public/{BUCKET_NAME}/"
    ):
        return media_source

    client = supabase or _get_supabase_admin()
    data, content_type, inferred_filename = _load_media_bytes(media_source)

    final_filename = _sanitize_filename(filename) if filename else inferred_filename
    safe_source_id = _sanitize_filename(source_id)
    storage_path = f"tests/{safe_source_id}/{final_filename}"

    client.storage.from_(BUCKET_NAME).upload(
        path=storage_path,
        file=data,
        file_options={
            "content-type": content_type,
            "upsert": "true",
        },
    )

    public_url = client.storage.from_(BUCKET_NAME).get_public_url(storage_path)
    return public_url


def upload_test_media(test: RawTest, supabase: Optional[Client] = None) -> RawTest:
    """Upload all audio and image assets in a RawTest and replace URLs with Supabase Public URLs."""
    client = supabase or _get_supabase_admin()
    updated_groups = []

    for g_idx, group in enumerate(test.groups, start=1):
        new_audio_url: Optional[str] = None
        if group.audio_url:
            ext = Path(urlparse(group.audio_url).path).suffix or ".mp3"
            audio_filename = f"p{group.part_number}_g{g_idx}_audio{ext}"
            new_audio_url = upload_media(
                media_source=group.audio_url,
                source_id=test.source_id,
                filename=audio_filename,
                supabase=client,
            )

        new_image_urls: list[str] = []
        for img_idx, img_src in enumerate(group.image_urls, start=1):
            if not img_src:
                continue
            ext = Path(urlparse(img_src).path).suffix
            if ext.lower() not in {".jpg", ".jpeg", ".png", ".webp", ".gif"}:
                ext = ".jpg"
            img_filename = f"p{group.part_number}_g{g_idx}_img{img_idx}{ext}"
            uploaded_img = upload_media(
                media_source=img_src,
                source_id=test.source_id,
                filename=img_filename,
                supabase=client,
            )
            if uploaded_img:
                new_image_urls.append(uploaded_img)

        updated_groups.append(
            group.model_copy(
                update={
                    "audio_url": new_audio_url,
                    "image_urls": new_image_urls,
                }
            )
        )

    return test.model_copy(update={"groups": updated_groups})
