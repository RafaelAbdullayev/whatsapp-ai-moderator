@echo off
title WhatsApp AI Moderator Launcher
color 0A

echo ===================================================
echo 🚀 WhatsApp AI Moderator ishe salinir...
echo ===================================================
echo.

echo [1/2] Python AI Server ishe salinir (DeepSeek + YENI FUNKSIYALAR)...
:: Запускаем Python сервер в новом окне и оставляем его открытым (/k)
start "Python AI Server" cmd /k "python ai_server_deepseek_final.py"

:: Ждем 3 секунды, чтобы сервер успел полностью включиться
timeout /t 3 /nobreak >nul

echo [2/2] Node.js WhatsApp Bot ishe salinir (YENI ADMIN KOMANDALARI)...
:: Запускаем бота в новом окне
start "WhatsApp Bot Node.js" cmd /k "npm start"

echo.
echo ===================================================
echo ✅ BUTUN PROSESLER ISHLIYIR!
echo ===================================================
echo.
echo 📱 YENI XUSUSIYYETLER:
echo   • Instagram, Facebook, TikTok, Telegram linkleri silinir
echo   • Reklam mesajlari admin icazesi olmadan silinir
echo   • Sekil paylasimi qadagandir
echo.
echo 👑 ADMIN KOMANDALARI:
echo   !admin      - Panel
echo   !stats      - Statistika
echo   !warnings   - Xeberdarliqlar
echo   !addsocial  - Sosial media elave et
echo   !addcasino  - Casino elave et
echo   !test       - Mesaji test et
echo.
echo 📂 Acilan pencereler:
echo   1. Python AI Server (http://127.0.0.1:8000)
echo   2. WhatsApp Bot (QR kod skan edin)
echo.
echo Bu pencereni baglaya bilersiniz.
echo ===================================================
pause