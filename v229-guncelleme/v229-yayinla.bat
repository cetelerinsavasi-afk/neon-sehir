@echo off
chcp 65001 >nul
setlocal
title Neon Sehir v229 yayinla
REM =====================================================================
REM  v229 - ucarken takilma, hastane duzeni, studyolarda koltuk + dakika sayaci,
REM  marina, helikopter, ucan kaykay animasyonu (v228 dahil - toplu paket)
REM  Adimlar: dosyalari kopyala -> testler -> derleme -> Firebase fonksiyonlari
REM           -> commit -> push (Cloudflare push ile yayina alir)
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
call node --test functions/scripts/v228.test.mjs
if errorlevel 1 (
  echo [HATA] v228 sunucu testleri gecmedi. Yayinlama durduruldu.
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
echo [4/6] Firebase fonksiyonlari (studyolar + teknoloji ussu magazasi)...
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
git commit -m "v229: ucarken takilma / gorunmez duvarlar, hastane duzeni, studyolarda koltuk + dakika sayaci, marina, helikopter patlamasi ve yol tarifi, ucan kaykay animasyonu | v228: haber ajansi, resim atolyesi + muzik studyosu, teknoloji ussu, 2 katli hastane + pist, gorunmez duvar / cati duzeltmeleri, borsa alis-satis fiyati, tum ceteler sohbeti"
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
echo  v229 yayinda. Oyuncular bosta iken sayfa bir kez yenilenir (minBuild 229).
echo ===============================================
pause
