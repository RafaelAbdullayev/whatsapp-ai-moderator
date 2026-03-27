@echo off
title WhatsApp AI Moderator - LOG VIEWER
color 0F

:menu
cls
echo ===================================================
echo 📋 WhatsApp AI Moderator - LOG VIEWER
echo ===================================================
echo.
echo 1. 📝 Son 50 log qeydini goster
echo 2. 📊 Canli log izle (Ctrl+C ile cix)
echo 3. 🗑️ Log faylini sil
echo 4. 📁 Kohn log fayllarini goster
echo 5. 🔍 Log-da axtar
echo 6. 🚪 Cixis
echo.
echo ===================================================
echo.

set /p secim="Secim edin (1-6): "

if "%secim%"=="1" goto showlast
if "%secim%"=="2" goto follow
if "%secim%"=="3" goto clearlog
if "%secim%"=="4" goto showold
if "%secim%"=="5" goto search
if "%secim%"=="6" exit

:showlast
cls
echo 📝 Son 50 log qeydi:
echo ===================================================
if exist bot_logs.txt (
    powershell -Command "Get-Content bot_logs.txt -Tail 50"
) else (
    echo Log fayli movcud deyil!
)
echo.
pause
goto menu

:follow
cls
echo 📊 Canli log izle (Ctrl+C ile cix):
echo ===================================================
if exist bot_logs.txt (
    powershell -Command "Get-Content bot_logs.txt -Wait"
) else (
    echo Log fayli movcud deyil!
    pause
    goto menu
)
goto menu

:clearlog
cls
if exist bot_logs.txt (
    echo ⚠️ Log fayli silinir...
    del bot_logs.txt
    echo ✅ Log fayli silindi!
) else (
    echo Log fayli movcud deyil!
)
echo.
pause
goto menu

:showold
cls
echo 📁 Kohn log fayllari:
echo ==================================================
dir bot_logs_*.txt 2>nul
if errorlevel 1 echo Kohn log fayli tapilmadi!
echo.
pause
goto menu

:search
cls
set /p axtar="Axtarmaq istediyiniz sozu yazin: "
echo.
echo 🔍 Axtarilir: "%axtar%"
echo ==================================================
if exist bot_logs.txt (
    find /i "%axtar%" bot_logs.txt
) else (
    echo Log fayli movcud deyil!
)
echo.
pause
goto menu