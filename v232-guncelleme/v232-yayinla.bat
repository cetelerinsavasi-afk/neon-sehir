@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title Neon Sehir v232 yayinla
REM =====================================================================
REM  v232 - uzak sehir silueti (helikopter / aracta sehir gorunur), yuvarlak kutular
REM  indeksli (-%%26 geometri bellegi), parca yukleme takilmasi
REM  Adimlar: kontrol -> kopyala -> testler -> derleme -> commit -> push
REM  Sunucu (Firebase fonksiyonlari / kurallar) DEGISMEDI, yuklenmez.
REM  Kontrol: hedef dosyalar v231'den sonra degismisse HICBIR SEY kopyalanmaz.
REM =====================================================================
set "PROJ=%USERPROFILE%\Downloads\neon-sehir"
if not exist "%PROJ%\package.json" (
  echo [HATA] Proje bulunamadi: %PROJ%
  echo Proje klasoru farkliysa bu dosyadaki PROJ satirini duzelt.
  pause
  exit /b 1
)

echo.
echo [1/6] Dosyalar kontrol ediliyor...
set "BAD="
call :chk "src\components\City\cityEngine.js" 0578e5760ea443f88bb0ef57c11ac41dc40cbbbb467771e461c549f86b047bf8 ae7d6974d8fa6eb4d36fdcfbe876a806151b048ede46501d9e99eba11112d6a0
call :chk "src\components\City\world\outerWorld.js" 73033c6794ed10996decba9e9186c888bab1f9584ac1ec16cd98bc8bb51ce514 d365bdf3b38761b063d21eb68f450a7fc9d82549770ff02030f2ac6fcd6dfb2f
call :chk "src\components\City\vehicles.js" d3711d6f2bf64c8c5813de73edf1e4f4aba39323e2d61d2de81ff4915e869712 dcc051d7775630fbeb92465781211bd8feace16705941b567807d14dc24cfef2
call :chk "src\components\HouseScreen\houseCatalog.js" 06bbdcd2fd517d2fdc11ce45f7d9415a77fbbbbc43a31fa6aef407525bb7758b 2944b76a3c128c9d21706d2fb8d817a037e5476994f399e71308e5acff480160
call :chk "src\lib\forceUpdate.js" 17626ee243186cbea64ca235d0a1df3d003c22d1d7de04aed356b1df7ab68cee 3954ffe537f4cc44996005fca28400a64bd2bdb39fe4adb1d2f48583ac078692
call :chk "public\neon-flags.json" 38ac83aaa581b86d296df4aa5537b1d3d821edf95af4b7e5bbe2e2b340586905 632003a691ad2eb0b0b101448e562e9cc84d6ac603865507f0b0ec3a5b121d1f
if defined BAD (
  echo.
  echo [DUR] Yukaridaki dosyalar v231'den sonra degismis.
  echo Ustune yazilirsa o degisiklikler kaybolur. Hicbir sey kopyalanmadi.
  echo Guncel projeyi zipleyip gonder, duzeltmeyi onun uzerine yapayim.
  pause
  exit /b 1
)
echo Tamam.

echo.
echo [2/6] Dosyalar kopyalaniyor...
xcopy "%~dp0dosyalar\*" "%PROJ%\" /E /Y /I /Q >nul
if errorlevel 1 (
  echo [HATA] Kopyalama basarisiz.
  pause
  exit /b 1
)
cd /d "%PROJ%"

echo.
echo [3/6] Testler...
call node --test "tests/city/*.test.mjs" "tests/ui/*.test.mjs"
if errorlevel 1 (
  echo [HATA] Testler gecmedi. Yayinlama durduruldu.
  pause
  exit /b 1
)

echo.
echo [4/6] Derleme...
call npm run build
if errorlevel 1 (
  echo [HATA] Derleme basarisiz. Yayinlama durduruldu.
  pause
  exit /b 1
)

echo.
echo [5/6] Commit...
git add -A
git commit -m "v232: uzak sehir silueti (helikopter / aracta sehir gorunur, parcalar birden belirmez), yuvarlak kutular indeksli (geometri bellegi 194 -> 144 MB), parca yukleme takilmasi (sinir payi + boyut butcesi)"
echo.
echo [6/6] Push (Cloudflare yayina alir)...
git push
if errorlevel 1 (
  echo [HATA] Push basarisiz. Internet / GitHub girisini kontrol edip "git push" calistir.
  pause
  exit /b 1
)
echo.
echo ===============================================
echo  v232 yayinda. Oyuncular bosta iken sayfa bir kez yenilenir (minBuild 232).
echo  Bir cihazda sorun olursa: tarayici konsolunda localStorage.setItem('neon.noFar','1')
echo ===============================================
pause
exit /b 0

:chk
set "F=%PROJ%\%~1"
if not exist "%F%" (
  echo   EKSIK: %~1
  set "BAD=1"
  goto :eof
)
set "H="
for /f "usebackq delims=" %%h in (`powershell -NoProfile -Command "(Get-FileHash -Algorithm SHA256 -LiteralPath '%F%').Hash.ToLower()"`) do set "H=%%h"
if /i "!H!"=="%~2" goto :eof
if /i "!H!"=="%~3" goto :eof
echo   DEGISMIS: %~1
set "BAD=1"
goto :eof
