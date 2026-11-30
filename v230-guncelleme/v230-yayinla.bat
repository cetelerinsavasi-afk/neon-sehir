@echo off
chcp 65001 >nul
setlocal
title Neon Sehir v230 yayinla
REM =====================================================================
REM  v230 - supheden isimsiz kart, sampiyona odulleri (400/300/200/150 bin),
REM  Cafe + Bar hisseleri kalkti (tek seferlik odeme + SMS)
REM  Adimlar: dosyalari kopyala -> testler -> derleme -> Firebase fonksiyonlari
REM           -> commit -> push (Cloudflare push ile yayina alir)
REM  NOT: Fonksiyon yuklenmezse commit / push YAPILMAZ (istemci sunucudan once gitmesin).
REM =====================================================================
set "PROJ=%USERPROFILE%\Downloads\neon-sehir"
if not exist "%PROJ%\package.json" (
  echo [HATA] Proje bulunamadi: %PROJ%
  echo Proje klasoru farkliysa bu dosyadaki PROJ satirini duzelt.
  pause
  exit /b 1
)
echo.
echo [1/6] Dosyalar kopyalaniyor...
xcopy "%~dp0dosyalar\*" "%PROJ%\" /E /Y /I /Q >nul
if errorlevel 1 (
  echo [HATA] Kopyalama basarisiz.
  pause
  exit /b 1
)
cd /d "%PROJ%"

echo.
echo [2/6] Testler...
call node --test functions/scripts/v230.test.mjs functions/scripts/v219.test.mjs functions/scripts/champ-prizes.test.mjs
if errorlevel 1 (
  echo [HATA] v230 sunucu testleri gecmedi. Yayinlama durduruldu.
  pause
  exit /b 1
)
call node --test "tests/city/*.test.mjs" "tests/ui/*.test.mjs"
if errorlevel 1 (
  echo [HATA] Istemci testleri gecmedi. Yayinlama durduruldu.
  pause
  exit /b 1
)

echo.
echo [3/6] Derleme...
call npm run build
if errorlevel 1 (
  echo [HATA] Derleme basarisiz. Yayinlama durduruldu.
  pause
  exit /b 1
)

echo.
echo [4/6] Firebase fonksiyonlari (borsa cafe/bar kapanisi + sampiyona odulleri)...
call firebase deploy --only functions
if errorlevel 1 (
  echo Ilk deneme bitmedi, bir kez daha deneniyor...
  call firebase deploy --only functions
  if errorlevel 1 (
    echo [HATA] Fonksiyonlar yuklenemedi. Commit / push YAPILMADI.
    echo Tekrar calistirabilirsin: dosyalar zaten kopyalandi.
    pause
    exit /b 1
  )
)

echo.
echo [5/6] Commit...
git add -A
git commit -m "v230: suphe sekmesinde isimsiz bagis karti (yol kenari saticilari) duzeldi, sampiyona odulleri 400/300/200/150 bin, Cafe ve Bar hisseleri kalkti (hisse basi degerden tek seferlik odeme + SMS)"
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
echo  v230 yayinda. Oyuncular bosta iken sayfa bir kez yenilenir (minBuild 230).
echo  Cafe / Bar odemesi ilk saat basinda (xx:01) yapilir, SMS'ler o an gider.
echo ===============================================
pause
