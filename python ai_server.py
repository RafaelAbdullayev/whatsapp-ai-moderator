# ai_server.py - СТРОГИЙ АДМИН (ФИНАЛЬНАЯ ВЕРСИЯ)
import os
import json
import re
import logging
import asyncio
import aiohttp
from datetime import datetime, timedelta
from fastapi import FastAPI
from pydantic import BaseModel
from dotenv import load_dotenv

# Загружаем ключи из файла .env (чтобы не светить их в коде)
load_dotenv()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI()

# ===========================================================
# 🔑 API НАСТРОЙКИ
# ===========================================================
VIRUSTOTAL_API_KEY = os.getenv("VIRUSTOTAL_API_KEY")
VIRUSTOTAL_URL = "https://www.virustotal.com/api/v3/urls"
DEEPSEEK_API_KEY = os.getenv("DEEPSEEK_API_KEY")

# ===========================================================
# МОДЕЛИ ДАННЫХ
# ===========================================================
class MessageRequest(BaseModel):
    message: str
    sender: str
    chat_id: str
    is_group: bool

class ModeratorResponse(BaseModel):
    action: str  # "nothing", "delete", "ban"
    reason: str
    response_text: str

# ===========================================================
# СИСТЕМА ПРЕДУПРЕЖДЕНИЙ
# ===========================================================
WARNINGS_FILE = "warnings.json"
CACHE_FILE = "vt_cache.json"

def load_json(file):
    try:
        with open(file, 'r', encoding='utf-8') as f:
            return json.load(f)
    except:
        return {}

def save_json(file, data):
    with open(file, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

def add_warning(sender, chat_id):
    warnings = load_json(WARNINGS_FILE)
    key = f"{sender}_{chat_id}"
    now = datetime.now()
    
    if key in warnings:
        last_warning = datetime.fromisoformat(warnings[key]["last_warning"])
        if now - last_warning > timedelta(hours=24):
            warnings[key] = {"count": 1, "last_warning": now.isoformat()}
        else:
            warnings[key]["count"] += 1
            warnings[key]["last_warning"] = now.isoformat()
    else:
        warnings[key] = {"count": 1, "last_warning": now.isoformat()}
    
    save_json(WARNINGS_FILE, warnings)
    return warnings[key]["count"]

def get_warning_count(sender, chat_id):
    warnings = load_json(WARNINGS_FILE)
    key = f"{sender}_{chat_id}"
    if key in warnings:
        last_warning = datetime.fromisoformat(warnings[key]["last_warning"])
        if datetime.now() - last_warning > timedelta(hours=24):
            del warnings[key]
            save_json(WARNINGS_FILE, warnings)
            return 0
        return warnings[key]["count"]
    return 0

# ===========================================================
# 🛑 СПИСКИ ФИЛЬТРАЦИИ И ВАКАНСИИ
# ===========================================================
BAD_WORDS = [
    "sik", "sikir", "sikim", "siksən", "sikər", "sikdir", "sikiş", 
    "amcıq", "amcığ", "amına", "göt", "götü", "götvərən", 
    "qəhbə", "orospu", "malaş", "peysər", "siktir", 
    "хуй", "пизда", "ебать", "блядь", "сука", "мудак", "пидор", "шлюха",
    "fuck", "shit", "bitch", "dick", "pussy", "whore"
]

CASINO_BLACKLIST = [
    "vavada", "pinup", "playfortuna", "riobet", "casino-x", "mystake", 
    "1xbet", "fonbet", "olimpbet", "888casino", "casino", "kazino", 
    "казино", "poker", "bet", "stavka", "ставка", "букмекер", "jackpot"
]

def is_vacancy(text):
    text_lower = text.lower()
    
    # Ищем только самостоятельные слова (благодаря \b), а не куски других слов
    vacancy_keywords = [
        r'iş', r'is', r'vakansiya', r'mühasib', r'maaş', r'işçi', r'şirkət', 
        r'cv', r'təcrübə', r'full-time', r'вакансия', r'работа', 
        r'требуется', r'зарплата', r'резюме', r'job', r'vacancy', r'hiring'
    ]
    pattern = r'\b(?:' + '|'.join(vacancy_keywords) + r')\b'
    
    if re.search(pattern, text_lower, re.IGNORECASE):
        return True

    # Проверка на наличие телефона вместе со словом "работа"
    phone_pattern = r'\b0[1-9][0-9]{8}\b|\b\+994[0-9]{9}\b'
    if re.search(phone_pattern, text):
        return True
        
    return False

def extract_domains(text):
    url_pattern = r'https?://[^\s]+|www\.[^\s]+|[a-zA-Z0-9][-a-zA-Z0-9]*\.[a-zA-Z]{2,}'
    urls = re.findall(url_pattern, text.lower())
    domains = [url.replace('http://', '').replace('https://', '').replace('www.', '').split('/')[0] for url in urls]
    return domains

def check_casino_blacklist(domain):
    domain_lower = domain.lower()
    for casino in CASINO_BLACKLIST:
        if casino in domain_lower:
            return True, casino
    return False, None

# ===========================================================
# 🔬 VIRUSTOTAL ПРОВЕРКА
# ===========================================================
async def check_virustotal(domain):
    if not VIRUSTOTAL_API_KEY: 
        return False
        
    cache = load_json(CACHE_FILE)
    if domain in cache:
        cache_time = datetime.fromisoformat(cache[domain]["time"])
        if datetime.now() - cache_time < timedelta(hours=24):
            return cache[domain]["malicious"]
    
    try:
        async with aiohttp.ClientSession() as session:
            headers = {"x-apikey": VIRUSTOTAL_API_KEY}
            async with session.post(VIRUSTOTAL_URL, headers=headers, data={"url": f"https://{domain}"}) as response:
                if response.status == 200:
                    data = await response.json()
                    analysis_id = data.get("data", {}).get("id")
                    
                    if analysis_id:
                        await asyncio.sleep(2)
                        async with session.get(f"https://www.virustotal.com/api/v3/analyses/{analysis_id}", headers=headers) as res:
                            if res.status == 200:
                                result = await res.json()
                                stats = result.get("data", {}).get("attributes", {}).get("stats", {})
                                is_malicious = stats.get("malicious", 0) > 0 or stats.get("suspicious", 0) > 0
                                cache[domain] = {"malicious": is_malicious, "time": datetime.now().isoformat()}
                                save_json(CACHE_FILE, cache)
                                return is_malicious
    except Exception as e:
        logger.error(f"❌ VirusTotal error: {e}")
    
    return False

# ===========================================================
# 🎯 ОСНОВНАЯ ФУНКЦИЯ МОДЕРАЦИИ
# ===========================================================
@app.post("/moderate", response_model=ModeratorResponse)
async def moderate_message(request: MessageRequest):
    message_lower = request.message.lower()
    user_mention = f"@{request.sender.split('@')[0]}"
    
    # 1. ПРОВЕРКА НА МАТЫ
    if any(word in message_lower for word in BAD_WORDS):
        count = add_warning(request.sender, request.chat_id)
        if count >= 3:
            return ModeratorResponse(action="ban", reason="Мат", response_text=f"{user_mention} 🚫 Siz qrup qaydalarını 3 dəfə pozduğunuza görə qrupdan kənarlaşdırıldınız.")
        return ModeratorResponse(action="delete", reason="Мат", response_text=f"{user_mention} ⚠️ Qrupda söyüş söymək qəti qadağandır. Bu sizin {count}/3 xəbərdarlığınızdır.")

    # 2. ПРОВЕРКА ССЫЛОК (КАЗИНО И ВИРУСЫ)
    domains = extract_domains(message_lower)
    for domain in domains:
        is_casino, casino_name = check_casino_blacklist(domain)
        if is_casino or await check_virustotal(domain):
            count = add_warning(request.sender, request.chat_id)
            if count >= 3:
                return ModeratorResponse(action="ban", reason="Казино/Вирус", response_text=f"{user_mention} 🚫 Qadağan olunmuş linklər paylaşdığınız üçün qrupdan kənarlaşdırıldınız.")
            return ModeratorResponse(action="delete", reason="Казино/Вирус", response_text=f"{user_mention} ⚠️ Qrupda kazino və ya təhlükəli linklər paylaşmaq qadağandır. Xəbərdarlıq: {count}/3.")

    # 3. ВАКАНСИИ (Разрешаем)
    if is_vacancy(request.message):
        return ModeratorResponse(action="nothing", reason="Vacancy", response_text="")

    # 4. ПРОВЕРКА НА ПЕРЕПИСКУ / ФЛУД (Меньше 7 слов и это не вакансия)
    words = message_lower.split()
    if len(words) < 7:
        return ModeratorResponse(
            action="delete", 
            reason="Short message / Chatting", 
            response_text=f"{user_mention} ⚠️ Salam! Bu qrup yalnız vakansiyalar və iş axtarışı üçündür. Şəxsi yazışmalar qadağandır. Zəhmət olmasa tam vakansiya mətni yazın."
        )

    # Нормальное сообщение
    return ModeratorResponse(action="nothing", reason="Normal", response_text="")

# ===========================================================
# 📊 ДОПОЛНИТЕЛЬНЫЕ ENDPOINTS
# ===========================================================
@app.get("/health")
async def health_check():
    return {"status": "ok", "bad_words": len(BAD_WORDS), "casino_blacklist": len(CASINO_BLACKLIST)}

@app.post("/clear_all_warnings")
async def clear_all_warnings():
    save_json(WARNINGS_FILE, {})
    return {"status": "ok", "message": "✅ Bütün xəbərdarlıqlar silindi!"}

if __name__ == "__main__":
    import uvicorn
    print("=" * 50)
    print("🚀 WhatsApp AI Moderator Server (FINAL)")
    print("📡 Сервер запускается на http://127.0.0.1:8000")
    print("=" * 50)
    uvicorn.run(app, host="127.0.0.1", port=8000)