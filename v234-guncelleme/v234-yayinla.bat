@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title Neon Sehir v234 yayinla
REM =====================================================================
REM  v234 - uzak binalar kendi modelinin sade haliyle (kutu siluet kalkti: stadyum yuvarlak,
REM  tribunler renkli). v232 + v233'u de icerir.
REM  Adimlar: kontrol -> kopyala -> testler -> derleme -> commit -> push
REM  Sunucu (Firebase fonksiyonlari / kurallar) DEGISMEDI, yuklenmez.
REM  Kontrol: hedef dosyalar v231 / v232 / v233 / v234 disinda bir halde ise HICBIR SEY kopyalanmaz.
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
call :chk "src\components\City\cityEngine.js" 0578e5760ea443f88bb0ef57c11ac41dc40cbbbb467771e461c549f86b047bf8 ae7d6974d8fa6eb4d36fdcfbe876a806151b048ede46501d9e99eba11112d6a0 a41fb66f57a0797d3ad5133d20e88c218326381717ce97bb80d49d314e349432 aa5d9cabf632bcaa233e71bd53d7be435bea764fc28db39279ad111195de0bb0
call :chk "src\components\City\world\outerWorld.js" 73033c6794ed10996decba9e9186c888bab1f9584ac1ec16cd98bc8bb51ce514 d365bdf3b38761b063d21eb68f450a7fc9d82549770ff02030f2ac6fcd6dfb2f d365bdf3b38761b063d21eb68f450a7fc9d82549770ff02030f2ac6fcd6dfb2f d365bdf3b38761b063d21eb68f450a7fc9d82549770ff02030f2ac6fcd6dfb2f
call :chk "src\components\City\vehicles.js" d3711d6f2bf64c8c5813de73edf1e4f4aba39323e2d61d2de81ff4915e869712 dcc051d7775630fbeb92465781211bd8feace16705941b567807d14dc24cfef2 8161eb7c4b0f1bd8a8d459257ab5e45413f7951b54c07d85bd87160c6adb69b6 8161eb7c4b0f1bd8a8d459257ab5e45413f7951b54c07d85bd87160c6adb69b6
call :chk "src\components\HouseScreen\houseCatalog.js" 06bbdcd2fd517d2fdc11ce45f7d9415a77fbbbbc43a31fa6aef407525bb7758b 2944b76a3c128c9d21706d2fb8d817a037e5476994f399e71308e5acff480160 2944b76a3c128c9d21706d2fb8d817a037e5476994f399e71308e5acff480160 2944b76a3c128c9d21706d2fb8d817a037e5476994f399e71308e5acff480160
call :chk "src\lib\forceUpdate.js" 17626ee243186cbea64ca235d0a1df3d003c22d1d7de04aed356b1df7ab68cee 3954ffe537f4cc44996005fca28400a64bd2bdb39fe4adb1d2f48583ac078692 71c8c47afe7739ac492b998ea480c7f8c3c70ff8c62ac21b22a0b8ce4043d2f6 4930975956e5a7fd4a0bfd750796edac1edbf8a0b36e6da42d64bfe21dcaa668
call :chk "public\neon-flags.json" 38ac83aaa581b86d296df4aa5537b1d3d821edf95af4b7e5bbe2e2b340586905 632003a691ad2eb0b0b101448e562e9cc84d6ac603865507f0b0ec3a5b121d1f 3c6ee0dfb5099a83f789de903d94a4aa2cc4d7a4a9d2d66fd2229c7360de52ec a0726a09fd365fa11ac920256b475a720d640bfd34e7a89021a73c6dac44e31e
call :chk "src\components\City\CityPhoto.jsx" 053a46ca5258e9bafc958a29f42a0def5e45bbe28318466527c10b1bf04bd2c4 053a46ca5258e9bafc958a29f42a0def5e45bbe28318466527c10b1bf04bd2c4 076ff163dedb9aa52d57cc687010bb850b1b60649d9d905e38c9a099af555519 076ff163dedb9aa52d57cc687010bb850b1b60649d9d905e38c9a099af555519
call :chk "src\components\City\HeistVideo.jsx" 8d904ec44622283af4436fc01a144e5f0d4e2fdb4d9bd5db77cfbbc8a0463ee7 8d904ec44622283af4436fc01a144e5f0d4e2fdb4d9bd5db77cfbbc8a0463ee7 986278b31a0f985b0c9ba9a4de41fe25a84fad93632ec5b408ade096fd194d91 986278b31a0f985b0c9ba9a4de41fe25a84fad93632ec5b408ade096fd194d91
call :chk "src\components\City\world\animals.js" 8d188b1d98eba7fd19d43a5656f6225acd11c0129c4d5dbdb32e4055d4dd1340 8d188b1d98eba7fd19d43a5656f6225acd11c0129c4d5dbdb32e4055d4dd1340 4d47872966f7ffacec1892d223b52c23defd76aa4b46610e7962974b35b3331a 4d47872966f7ffacec1892d223b52c23defd76aa4b46610e7962974b35b3331a
call :chk "src\components\City\stadium.js" 371e4e7af52505ea638bcafa9d7151e501aceaa29718b93752449e1a093de391 371e4e7af52505ea638bcafa9d7151e501aceaa29718b93752449e1a093de391 371e4e7af52505ea638bcafa9d7151e501aceaa29718b93752449e1a093de391 4b045ef9364b864be93514f87b78803ef856d49dcf3a16cf3839f470d306f8b3
if defined BAD (
  echo.
  echo [DUR] Yukaridaki dosyalar beklenmeyen bir halde ^(v231 / v232 / v233 disinda degismis^).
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
git commit -m "v234: uzak binalar kendi modelinin sade haliyle (kucuk parcalar atilir, sekil ve renk orijinal; stadyum tribunleri kendi uzak koltuk modeliyle) - kutu siluet kalkti | v233: uyuyan nesneler, uzak dokular | v232: uzak sehir, yuvarlak kutular"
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
echo  v234 yayinda. Oyuncular bosta iken sayfa bir kez yenilenir (minBuild 234).
echo  Bir cihazda sorun olursa tarayici konsolunda:
echo    localStorage.setItem('neon.noSleep','1')     uyuyan nesneler kapanir
echo    localStorage.setItem('neon.noTexPark','1')   doku park kapanir
echo    localStorage.setItem('neon.noFar','1')       uzak sehir silueti kapanir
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
if /i "!H!"=="%~4" goto :eof
if /i "!H!"=="%~5" goto :eof
echo   DEGISMIS: %~1
set "BAD=1"
goto :eof
