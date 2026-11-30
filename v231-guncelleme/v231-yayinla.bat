@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title Neon Sehir v231 yayinla
REM =====================================================================
REM  v231 - helikopterin yaninda "Helikoptere bin" cikmiyordu (kalan pilot kilidi)
REM  Adimlar: kontrol -> kopyala -> testler -> derleme -> RTDB kurallari -> commit -> push
REM  Kontrol: hedef dosyalar bu duzeltmenin yapildigi surumden farkliysa (arada baska
REM  bir guncelleme degistirmisse) HICBIR SEY kopyalanmaz, ustune yazilmaz.
REM =====================================================================
set "PROJ=%USERPROFILE%\Downloads\neon-sehir"
if not exist "%PROJ%\package.json" (
  echo [HATA] Proje bulunamadi: %PROJ%
  echo Proje klasoru farkliysa bu dosyadaki PROJ satirini duzelt.
  pause
  exit /b 1
)

echo.
echo [1/7] Dosyalar kontrol ediliyor...
set "BAD="
call :chk "src\components\City\cityExtras.js" 389910a017ce109d79b447a3b3746d9420a3a73756d57b864669ed7dcd38fa9e x
call :chk "src\components\City\cityEngine.js" 4fb9c2850e52225f2b92df07e3ae607d14b79ff02913a1f3ba8963c055a81119 x
call :chk "database.rules.json" 5cc2f72bc325fd5f33e3c64c722b1979ed2f4cb5752698533506a2be521b5854 x
call :chk "src\lib\forceUpdate.js" 36200217c770efb39762fac1deb6c56fc5912ec8916ed6288d3b284f85419aa2 6d0ab4c7611a5520efd5e4945529ecf29f0efc93e55dfbab872704c99e7ef999
call :chk "public\neon-flags.json" ef693714e5535ab9d4737aed8a88e969abeb795b70606c6b53ae157c4cbba286 1b256317053f20511318ca2daa902428f79ab818fa87f753840f1136f3665356
if defined BAD (
  echo.
  echo [DUR] Yukaridaki dosyalar bu duzeltmenin yapildigi surumden sonra degismis.
  echo Ustune yazilirsa o degisiklikler kaybolur. Hicbir sey kopyalanmadi.
  echo Guncel projeyi zipleyip gonder, duzeltmeyi onun uzerine yapayim.
  pause
  exit /b 1
)
echo Tamam.

echo.
echo [2/7] Dosyalar kopyalaniyor...
xcopy "%~dp0dosyalar\*" "%PROJ%\" /E /Y /I /Q >nul
if errorlevel 1 (
  echo [HATA] Kopyalama basarisiz.
  pause
  exit /b 1
)
cd /d "%PROJ%"

echo.
echo [3/7] Testler...
call node --test "tests/city/*.test.mjs" "tests/ui/*.test.mjs"
if errorlevel 1 (
  echo [HATA] Testler gecmedi. Yayinlama durduruldu.
  pause
  exit /b 1
)

echo.
echo [4/7] Derleme...
call npm run build
if errorlevel 1 (
  echo [HATA] Derleme basarisiz. Yayinlama durduruldu.
  pause
  exit /b 1
)

echo.
echo [5/7] RTDB kurallari (helikopter kilidi)...
call firebase deploy --only database
if errorlevel 1 (
  echo Ilk deneme bitmedi, bir kez daha deneniyor...
  call firebase deploy --only database
  if errorlevel 1 (
    echo [HATA] Kurallar yuklenemedi. Commit / push YAPILMADI.
    echo Tekrar calistirabilirsin: dosyalar zaten kopyalandi.
    pause
    exit /b 1
  )
)

echo.
echo [6/7] Commit...
git add -A
git commit -m "v231: helikopterin yaninda Helikoptere bin cikmiyordu - pilot inip sehir durunca (telefon, mekan, arka plan) kilit kaliyordu; sehir durunca kilit birakilir, 2 dk yazilmayan kilit devralinir"
echo.
echo [7/7] Push (Cloudflare yayina alir)...
git push
if errorlevel 1 (
  echo [HATA] Push basarisiz. Internet / GitHub girisini kontrol edip "git push" calistir.
  pause
  exit /b 1
)
echo.
echo ===============================================
echo  v231 yayinda. Oyuncular bosta iken sayfa bir kez yenilenir (minBuild 231).
echo  Su an kilit kalmis olsa bile en gec 2 dakika icinde buton cikar.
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
