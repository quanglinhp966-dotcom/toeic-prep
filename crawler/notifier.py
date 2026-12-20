from __future__ import annotations

import os
import httpx


def send_telegram_message(message: str) -> bool:
    """Send a notification via Telegram Bot API.

    If TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is not configured, prints to
    console and returns False without raising an error.
    """
    token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.getenv("TELEGRAM_CHAT_ID", "").strip()

    if not token or not chat_id:
        print(f"[Notifier - Console]\n{message}")
        return False

    url = f"https://api.telegram.org/bot{token}/sendMessage"
    payload = {
        "chat_id": chat_id,
        "text": message,
        "parse_mode": "HTML",
        "disable_web_page_preview": True,
    }

    try:
        with httpx.Client(timeout=15.0) as client:
            resp = client.post(url, json=payload)
            resp.raise_for_status()
        print("[Notifier] Đã gửi thông báo Telegram thành công.")
        return True
    except Exception as exc:
        print(f"[Notifier] Gửi Telegram thất bại: {exc}")
        print(f"[Notifier - Nội dung]\n{message}")
        return False
