# FB AI Bot — সম্পূর্ণ Setup গাইড

## ফোল্ডার স্ট্রাকচার
```
fb-ai-bot/
├── app.py                  ← Main server
├── .env                    ← তোমার secret keys (git-এ দিও না!)
├── .env.example            ← Template
├── requirements.txt
├── render.yaml             ← Render deploy config
├── google_creds.json       ← Google Service Account (নিজে নামাও)
├── knowledge/              ← এখানে Excel/CSV files রাখো
│   └── products.xlsx       ← example
└── utils/
    ├── ai_router.py        ← Gemini → Groq
    ├── knowledge.py        ← Data loader
    ├── order_handler.py    ← Google Sheets
    └── facebook.py         ← FB API
```

---

## Step 1 — Python Environment Setup

```bash
cd fb-ai-bot
python -m venv venv
source venv/bin/activate      # Mac/Linux
venv\Scripts\activate         # Windows

pip install -r requirements.txt
cp .env.example .env
```

---

## Step 2 — Facebook App Setup

1. https://developers.facebook.com → **Create App → Business**
2. **Messenger** product add করো
3. তোমার Facebook Page connect করো
4. **Page Access Token** copy করো → `.env`-এ `FB_PAGE_ACCESS_TOKEN=`
5. **App Secret** copy করো → `.env`-এ `FB_APP_SECRET=`
6. `.env`-এ `FB_VERIFY_TOKEN=` যেকোনো string দাও (যেমন: `mukitx_secret_2024`)

---

## Step 3 — AI API Keys

### Gemini (Free):
- https://aistudio.google.com → **Get API Key**
- `.env`-এ `GEMINI_API_KEY=` দাও

### Groq (Free):
- https://console.groq.com → **API Keys → Create**
- `.env`-এ `GROQ_API_KEY=` দাও

---

## Step 4 — Google Sheets Setup

### 4a. Service Account বানাও:
1. https://console.cloud.google.com
2. নতুন project create করো
3. **APIs & Services → Enable APIs → Google Sheets API** enable করো
4. **Google Drive API** ও enable করো
5. **Credentials → Create Credentials → Service Account**
6. Service account তৈরি করো, **JSON key download** করো
7. Downloaded file-এর নাম দাও `google_creds.json` এবং project folder-এ রাখো

### 4b. Sheet তৈরি করো:
1. Google Sheets-এ নতুন sheet বানাও: "Orders"
2. URL থেকে Sheet ID copy করো:
   `docs.google.com/spreadsheets/d/**THIS_PART**/edit`
3. `.env`-এ `GOOGLE_SHEET_ID=` দাও

### 4c. Permission দাও:
1. `google_creds.json` খোলো, `client_email` copy করো
2. Google Sheet-এ **Share** → ওই email paste করো → **Editor** permission দাও

---

## Step 5 — Knowledge Base Setup

### Supabase (Optional):
- `.env`-এ `SUPABASE_URL`, `SUPABASE_KEY`, `SUPABASE_TABLE` দাও
- Table-এ তোমার product data রাখো (যেকোনো column structure কাজ করবে)

### Excel/CSV:
- `knowledge/` ফোল্ডারে তোমার `.xlsx` বা `.csv` file রাখো
- Automatic load হবে

### Website Scraping:
- `.env`-এ `SCRAPE_URLS=https://yoursite.com/products` দাও

---

## Step 6 — Local Test করো

```bash
# Terminal 1: Server start
python app.py

# Terminal 2: ngrok দিয়ে expose করো (https://ngrok.com/download)
ngrok http 5000
```

ngrok যে URL দেবে (যেমন: `https://abc123.ngrok.io`), সেটা copy করো।

---

## Step 7 — Facebook Webhook Connect করো

1. Facebook Developer Console → তোমার App → Messenger → Settings
2. **Webhooks → Add Callback URL**:
   - URL: `https://abc123.ngrok.io/webhook`
   - Verify Token: `.env`-এর `FB_VERIFY_TOKEN` value
3. **messages**, **messaging_postbacks** subscribe করো
4. তোমার Page-এ Subscribe করো

---

## Step 8 — Test করো!

Facebook Page-এ নিজে message পাঠাও:
- "আপনাদের কাছে কি শার্ট আছে?" → AI reply দেবে
- "আমি একটা শার্ট অর্ডার করতে চাই, নাম: রাকিব, মোবাইল: 01712345678, ঠিকানা: ঢাকা" → Google Sheets-এ save হবে

---

## Step 9 — Render-এ Deploy (24/7)

1. https://render.com → GitHub repo connect করো
2. **New Web Service** → repo select
3. Environment Variables-এ সব `.env` values add করো
4. `google_creds.json` contents → একটা env var `GOOGLE_CREDS_JSON` হিসেবে দাও
5. **Deploy!**
6. Render URL দিয়ে Facebook webhook আবার update করো

---

## Common সমস্যা

| সমস্যা | সমাধান |
|--------|--------|
| Webhook verify হচ্ছে না | `FB_VERIFY_TOKEN` মিলছে কিনা দেখো |
| AI reply আসছে না | API keys ঠিক আছে কিনা, logs দেখো |
| Order sheet-এ যাচ্ছে না | Service account email-কে sheet-এ Editor করো |
| Gemini error | Quota শেষ হলে Groq auto-তে নেবে |

---

## Knowledge ফাইল format (Excel example)

| product_name | price | description | stock |
|-------------|-------|-------------|-------|
| সাদা শার্ট  | 500   | Cotton, M/L/XL | আছে |
| নীল পাঞ্জাবি | 800  | Eid special    | আছে |

Bot এই তথ্য দিয়ে customer-দের উত্তর দেবে।
