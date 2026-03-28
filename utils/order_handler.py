"""
Order Handler
=============
AI-detected order data → Google Sheets row
Sheet columns: Timestamp | Sender ID | Name | Mobile | Address | Item | Qty | Note | Status
"""

import os
import logging
from datetime import datetime
import gspread
from google.oauth2.service_account import Credentials

log = logging.getLogger(__name__)

SHEET_ID        = os.getenv("GOOGLE_SHEET_ID", "")
CREDS_FILE      = os.getenv("GOOGLE_CREDS_FILE", "google_creds.json")
SHEET_TAB_NAME  = os.getenv("SHEET_TAB_NAME", "Orders")

SCOPES = [
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/drive",
]

# Header row (auto-created if sheet is empty)
HEADERS = [
    "Timestamp", "Sender ID", "Customer Name", "Mobile",
    "Address", "Item", "Quantity", "Note", "Status"
]


def get_sheet():
    creds = Credentials.from_service_account_file(CREDS_FILE, scopes=SCOPES)
    gc    = gspread.authorize(creds)
    sh    = gc.open_by_key(SHEET_ID)

    try:
        worksheet = sh.worksheet(SHEET_TAB_NAME)
    except gspread.WorksheetNotFound:
        worksheet = sh.add_worksheet(title=SHEET_TAB_NAME, rows=1000, cols=20)
        worksheet.append_row(HEADERS)
        log.info(f"Created sheet tab: {SHEET_TAB_NAME}")

    # Add headers if sheet is empty
    if worksheet.row_count == 0 or worksheet.cell(1, 1).value != "Timestamp":
        worksheet.insert_row(HEADERS, 1)

    return worksheet


def process_order_if_any(sender_id: str, order_data: dict):
    """Save order to Google Sheets. Silently skip if sheet not configured."""
    if not SHEET_ID or not os.path.exists(CREDS_FILE):
        log.warning("Google Sheets not configured, order not saved.")
        return

    try:
        worksheet = get_sheet()
        row = [
            datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            sender_id,
            order_data.get("customer_name", "অজানা"),
            order_data.get("mobile", "অজানা"),
            order_data.get("address", "অজানা"),
            order_data.get("item", "অজানা"),
            order_data.get("quantity", "১"),
            order_data.get("note", ""),
            "নতুন",  # default status
        ]
        worksheet.append_row(row)
        log.info(f"Order saved to sheet: {order_data.get('customer_name')} - {order_data.get('item')}")

    except Exception as e:
        log.error(f"Failed to save order to Google Sheets: {e}", exc_info=True)
