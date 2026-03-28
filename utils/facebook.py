"""
Facebook Messenger API
======================
Send text reply to a user via Facebook Graph API
"""

import os
import logging
import requests

log = logging.getLogger(__name__)

PAGE_ACCESS_TOKEN = os.getenv("FB_PAGE_ACCESS_TOKEN", "")
FB_API_VERSION    = "v19.0"
FB_SEND_URL       = f"https://graph.facebook.com/{FB_API_VERSION}/me/messages"


def send_facebook_message(recipient_id: str, text: str):
    """Send a text message to a Facebook user."""
    if not PAGE_ACCESS_TOKEN:
        log.error("FB_PAGE_ACCESS_TOKEN not set!")
        return

    # Split long messages (FB limit: 2000 chars)
    chunks = [text[i:i+1900] for i in range(0, len(text), 1900)]

    for chunk in chunks:
        payload = {
            "recipient": {"id": recipient_id},
            "message":   {"text": chunk},
            "messaging_type": "RESPONSE",
        }
        try:
            resp = requests.post(
                FB_SEND_URL,
                params={"access_token": PAGE_ACCESS_TOKEN},
                json=payload,
                timeout=10,
            )
            if resp.status_code != 200:
                log.error(f"FB send error {resp.status_code}: {resp.text}")
            else:
                log.info(f"Message sent to {recipient_id}")
        except Exception as e:
            log.error(f"FB send exception: {e}")
