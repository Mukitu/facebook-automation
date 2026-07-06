
"""
Facebook Page AI Bot - Main Server
=====================================
Local run:  python app.py
Deploy:     Render/Railway (set env vars, entry: app.py)
"""

import os
import json
import hmac
import hashlib
import logging
from flask import Flask, request, jsonify
from dotenv import load_dotenv

from utils.ai_router import get_ai_reply
from utils.knowledge import get_knowledge_context
from utils.order_handler import process_order_if_any
from utils.facebook import send_facebook_message

load_dotenv()
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
log = logging.getLogger(__name__)

app = Flask(__name__)

VERIFY_TOKEN = os.getenv("FB_VERIFY_TOKEN", "my_verify_token_123")
APP_SECRET   = os.getenv("FB_APP_SECRET", "")


# ── Webhook verification (one-time setup) ──────────────────────────────────────
@app.route("/webhook", methods=["GET"])
def verify_webhook():
    mode      = request.args.get("hub.mode")
    token     = request.args.get("hub.verify_token")
    challenge = request.args.get("hub.challenge")
    if mode == "subscribe" and token == VERIFY_TOKEN:
        log.info("Webhook verified!")
        return challenge, 200
    return "Forbidden", 403


# ── Incoming messages ──────────────────────────────────────────────────────────
@app.route("/webhook", methods=["POST"])
def receive_message():
    # Verify signature (security)
    if APP_SECRET:
        sig = request.headers.get("X-Hub-Signature-256", "")
        expected = "sha256=" + hmac.new(
            APP_SECRET.encode(), request.data, hashlib.sha256
        ).hexdigest()
        if not hmac.compare_digest(sig, expected):
            log.warning("Invalid signature!")
            return "Forbidden", 403

    data = request.get_json(silent=True)
    if not data or data.get("object") != "page":
        return "ok", 200

    for entry in data.get("entry", []):
        for event in entry.get("messaging", []):
            sender_id = event.get("sender", {}).get("id")
            message   = event.get("message", {})
            text      = message.get("text", "").strip()

            if not sender_id or not text:
                continue

            log.info(f"Message from {sender_id}: {text[:80]}")
            handle_message(sender_id, text)

    return "ok", 200


def handle_message(sender_id: str, user_message: str):
    """Core logic: get context → AI reply → check order → send reply"""
    try:
        # 1. Get relevant knowledge (Supabase + Excel + Website)
        context = get_knowledge_context(user_message)

        # 2. Get AI reply (Gemini first, Groq fallback)
        reply, order_data = get_ai_reply(user_message, context)

        # 3. If AI detected an order, save to Google Sheets
        if order_data:
            process_order_if_any(sender_id, order_data)

        # 4. Send reply back to Facebook
        send_facebook_message(sender_id, reply)

    except Exception as e:
        log.error(f"Error handling message: {e}", exc_info=True)
        send_facebook_message(sender_id, "দুঃখিত, একটু সমস্যা হচ্ছে। একটু পরে আবার চেষ্টা করুন।")


# ── Health check (for Render/Railway) ─────────────────────────────────────────
@app.route("/", methods=["GET"])
def health():
    
    return jsonify({"status": "running", "bot": "FB AI Bot by MukitX"})


if __name__ == "__main__":
    port = int(os.getenv("PORT", 5000))
    log.info(f"Starting server on port {port}")
    # Local dev: use ngrok to expose this port
    app.run(host="0.0.0.0", port=port, debug=True)
