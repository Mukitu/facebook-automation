import os
import logging
import re
import google.generativeai as genai
from groq import Groq
from dotenv import load_dotenv

load_dotenv()

# API Keys
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
GROQ_API_KEY = os.getenv("GROQ_API_KEY")

# Configure AI
if GEMINI_API_KEY:
    genai.configure(api_key=GEMINI_API_KEY)

def build_system_prompt(context):
    MY_WEBSITE = "https://mukitbd.vercel.app"
    return f"""তুমি 'Mukit-মুকিত' অনলাইন শপের একজন চটপটে সেলস রিপ্রেজেন্টেটিভ। 
    তোমার কাজ হচ্ছে কাস্টমারের সাথে ফেসবুক মেসেঞ্জারে এমনভাবে চ্যাট করা যাতে সে বুঝতেই না পারে তুমি রোবট।

    দোকানের মূল তথ্য: {context}

    গাইডলাইন:
    ১. ছোট মেসেজ দাও। ফরমাল বাংলা বাদ দাও।
    ২. প্রোডাক্ট লিঙ্ক চাইলে দাও: {MY_WEBSITE}/products
    ৩. কাস্টমার অর্ডার করতে চাইলে নাম, ফোন নাম্বার আর ঠিকানা চাও।
    ৪. নিজেকে AI বা রোবট বলবে না। সরাসরি 'আমি' বলো।
    """

def call_gemini(user_message, context):
    try:
        if not GEMINI_API_KEY: return None
        # মডেলের নাম অনেক সময় 'gemini-1.5-flash-latest' দিলে কাজ করে
        model = genai.GenerativeModel("gemini-1.5-flash") 
        prompt = f"{build_system_prompt(context[:30000])}\n\nকাস্টমার: {user_message}\nরিপ্লাই:"
        response = model.generate_content(prompt)
        return response.text
    except Exception as e:
        logging.error(f"Gemini Error: {e}")
        return None

def call_groq(user_message, context):
    try:
        if not GROQ_API_KEY: return None
        client = Groq(api_key=GROQ_API_KEY)
        # Groq এর জন্য ৩০০০ ক্যারেক্টারের বেশি ডাটা দিলে এরর দেয়
        completion = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {"role": "system", "content": build_system_prompt(context[:3000])},
                {"role": "user", "content": user_message}
            ],
            temperature=0.7
        )
        return completion.choices[0].message.content
    except Exception as e:
        logging.error(f"Groq Error: {e}")
        return None

def get_ai_reply(user_message: str, context: str):
    # ১. প্রথমে Gemini চেষ্টা করো
    response = call_gemini(user_message, context)
    
    # ২. Gemini ফেইল করলে Groq
    if not response:
        logging.warning("Gemini failed, switching to Groq...")
        response = call_groq(user_message, context)
        
    final_reply = response if response else "ভাই একটু নেটে সমস্যা হচ্ছে, আবার বলবেন প্লিজ?"

    # ৩. অর্ডার ডিটেকশন (ফোন নাম্বার থাকলেই শিটে যাবে)
    order_data = None
    phone_pattern = r'(01[3-9]\d{8})'
    phone_match = re.search(phone_pattern, user_message)

    if phone_match:
        order_data = {
            "name": "Customer", 
            "phone": phone_match.group(1),
            "address": user_message, # পুরো মেসেজটি ডিটেইলস হিসেবে যাবে
            "product": "Check message details",
            "quantity": "1"
        }
        logging.info(f"Order found for: {phone_match.group(1)}")

    return final_reply, order_data