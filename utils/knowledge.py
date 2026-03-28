"""
Knowledge Base
==============
Loads data from:
  1. Supabase (products / FAQ table)
  2. Excel / CSV files (from /knowledge/ folder)
  3. Website URL scraping

Result is a combined text context for the AI.
Cache is refreshed every CACHE_MINUTES minutes.
"""

import os
import time
import logging
import requests
import pandas as pd
from supabase import create_client, Client
from bs4 import BeautifulSoup

log = logging.getLogger(__name__)

# ── Config ─────────────────────────────────────────────────────────────────────
SUPABASE_URL    = os.getenv("SUPABASE_URL", "")
SUPABASE_KEY    = os.getenv("SUPABASE_KEY", "")
SUPABASE_TABLE  = os.getenv("SUPABASE_TABLE", "products")   # change to your table name
WEBSITE_URLS    = os.getenv("SCRAPE_URLS", "").split(",")   # comma-separated URLs
EXCEL_FOLDER    = os.path.join(os.path.dirname(__file__), "..", "knowledge")
CACHE_MINUTES   = int(os.getenv("KNOWLEDGE_CACHE_MINUTES", "30"))

# ── In-memory cache ────────────────────────────────────────────────────────────
_cache = {"text": "", "loaded_at": 0}


def get_knowledge_context(user_message: str = "") -> str:
    """Return combined knowledge text (cached)."""
    now = time.time()
    if now - _cache["loaded_at"] < CACHE_MINUTES * 60 and _cache["text"]:
        return _cache["text"]

    parts = []

    # 1. Supabase
    sb_text = load_from_supabase()
    if sb_text:
        parts.append(f"=== পণ্য / তথ্য (Supabase) ===\n{sb_text}")

    # 2. Excel / CSV files
    excel_text = load_from_excel_folder()
    if excel_text:
        parts.append(f"=== ফাইল থেকে তথ্য ===\n{excel_text}")

    # 3. Website scraping
    web_text = scrape_websites()
    if web_text:
        parts.append(f"=== ওয়েবসাইট থেকে তথ্য ===\n{web_text}")

    combined = "\n\n".join(parts)
    _cache["text"] = combined
    _cache["loaded_at"] = now
    log.info(f"Knowledge reloaded: {len(combined)} chars")
    return combined


# ── Supabase ───────────────────────────────────────────────────────────────────
def load_from_supabase() -> str:
    if not SUPABASE_URL or not SUPABASE_KEY:
        return ""
    try:
        client: Client = create_client(SUPABASE_URL, SUPABASE_KEY)
        response = client.table(SUPABASE_TABLE).select("*").execute()
        rows = response.data or []
        if not rows:
            return ""

        lines = []
        for row in rows:
            # Flexible: join all values as key:value pairs
            line = " | ".join(f"{k}: {v}" for k, v in row.items() if v is not None)
            lines.append(line)

        log.info(f"Supabase: loaded {len(lines)} rows from '{SUPABASE_TABLE}'")
        return "\n".join(lines)

    except Exception as e:
        log.warning(f"Supabase load failed: {e}")
        return ""


# ── Excel / CSV ────────────────────────────────────────────────────────────────
def load_from_excel_folder() -> str:
    if not os.path.isdir(EXCEL_FOLDER):
        return ""

    all_text = []
    for fname in os.listdir(EXCEL_FOLDER):
        fpath = os.path.join(EXCEL_FOLDER, fname)
        try:
            if fname.endswith(".csv"):
                df = pd.read_csv(fpath)
            elif fname.endswith((".xlsx", ".xls")):
                df = pd.read_excel(fpath)
            else:
                continue

            # Convert rows to readable text
            text = df.to_string(index=False)
            all_text.append(f"--- {fname} ---\n{text}")
            log.info(f"Excel: loaded {fname} ({len(df)} rows)")

        except Exception as e:
            log.warning(f"Could not read {fname}: {e}")

    return "\n\n".join(all_text)


# ── Website scraping ───────────────────────────────────────────────────────────
def scrape_websites() -> str:
    if not any(WEBSITE_URLS):
        return ""

    texts = []
    headers = {"User-Agent": "Mozilla/5.0"}

    for url in WEBSITE_URLS:
        url = url.strip()
        if not url:
            continue
        try:
            resp = requests.get(url, headers=headers, timeout=10)
            soup = BeautifulSoup(resp.text, "html.parser")

            # Remove scripts/styles
            for tag in soup(["script", "style", "nav", "footer", "header"]):
                tag.decompose()

            text = soup.get_text(separator="\n", strip=True)
            # Limit per page
            text = "\n".join(
                line for line in text.splitlines() if len(line.strip()) > 20
            )[:3000]

            texts.append(f"--- {url} ---\n{text}")
            log.info(f"Scraped {url}: {len(text)} chars")

        except Exception as e:
            log.warning(f"Could not scrape {url}: {e}")

    return "\n\n".join(texts)


# ── Manual reload endpoint (optional) ─────────────────────────────────────────
def force_reload():
    """Call this to immediately refresh the cache."""
    _cache["loaded_at"] = 0
    return get_knowledge_context()
