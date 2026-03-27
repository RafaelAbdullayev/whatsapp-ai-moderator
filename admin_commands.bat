@echo off
title WhatsApp AI Moderator - ADMIN PANEL
color 0B

:menu
cls
echo ===================================================
echo 👑 ADMIN PANEL - WhatsApp AI Moderator
echo ===================================================
echo.
echo 1. 📊 Statistika (!stats)
echo 2. ⚠️ Xeberdarliqlar (!warnings)
echo 3. 🧹 Xeberdarliqlari sil (!clearwarnings)
echo 4. 🎰 Casino elave et (!addcasino)
echo 5. 📱 Sosial media elave et (!addsocial)
echo 6. 💰 Reklam sozu elave et (!addcommercial)
echo 7. 🧪 Mesaji test et (!test)
echo 8. 📋 Komandalari goster (!admin)
echo 9. 🚪 Cixis
echo.
echo ===================================================
echo.

set /p secim="Secim edin (1-9): "

if "%secim%"=="1" goto stats
if "%secim%"=="2" goto warnings
if "%secim%"=="3" goto clearwarnings
if "%secim%"=="4" goto addcasino
if "%secim%"=="5" goto addsocial
if "%secim%"=="6" goto addcommercial
if "%secim%"=="7" goto test
if "%secim%"=="8" goto adminhelp
if "%secim%"=="9" exit

:stats
cls
echo 📊 Statistika alinir...
curl -s http://127.0.0.1:8000/health
echo.
pause
goto menu

:warnings
cls
echo ⚠️ Xeberdarliqlar:
curl -s http://127.0.0.1:8000/warnings
echo.
pause
goto menu

:clearwarnings
cls
echo 🧹 Xeberdarliqlar silinir...
curl -s -X POST http://127.0.0.1:8000/clear_all_warnings
echo.
pause
goto menu

:addcasino
cls
set /p casino="Casino adi yaz (meselen: 1xbet): "
curl -s -X POST "http://127.0.0.1:8000/add_to_blacklist/casino/%casino%"
echo.
pause
goto menu

:addsocial
cls
set /p social="Sosial media yaz (meselen: instagram.com): "
curl -s -X POST "http://127.0.0.1:8000/add_to_blacklist/social/%social%"
echo.
pause
goto menu

:addcommercial
cls
set /p commercial="Reklam sozu yaz (meselen: endirim): "
curl -s -X POST "http://127.0.0.1:8000/add_to_blacklist/commercial/%commercial%"
echo.
pause
goto menu

:test
cls
set /p testtext="Test mesaji yaz: "
curl -s -X POST "http://127.0.0.1:8000/test_message?text=%testtext%"
echo.
pause
goto menu

:adminhelp
cls
echo ===================================================
echo 👑 ADMIN KOMANDALARI
echo ===================================================
echo.
echo 📊 STATISTIKA:
echo   !stats          - Umumi statistika
echo   !warnings       - Xeberdarliqlari goster
echo   !clearwarnings  - Butun xeberdarliqlari sil
echo.
echo 🎰 KASINO:
echo   !addcasino site.com     - Casino elave et
echo.
echo 📱 SOSIAL MEDIA:
echo   !addsocial site.com     - Sosial media elave et
echo.
echo 💰 KOMMERSIYA:
echo   !addcommercial soz      - Reklam sozu elave et
echo.
echo 🧪 TEST:
echo   !test mesaj metni       - Mesaji test et
echo.
echo ===================================================
echo.
pause
goto menu