@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title Neon Sehir v242 yayinla
REM =====================================================================
REM  v242 - carsi dukkanlarinda dugme, pist girisi tek parca yol, sehir ile park / karargah birlesimi,
REM  araba taklasi / ters kalma / inince yoluna devam, gercekci yerden kalkma.
REM  Proje v241 olmali (butun dosyalar kopyalanir).
REM  RTDB kurali: araba kaydina "fl" alani eklendi -> database kurali push'tan ONCE yuklenir.
REM  Firestore kurallari / indeksler / fonksiyonlar degismedi.
REM  Adimlar: kontrol -> kopyalama -> testler -> derleme -> RTDB kurali -> commit -> push
REM =====================================================================
set "PROJ=%USERPROFILE%\Downloads\neon-sehir"
set "SRC=%~dp0dosyalar"
if not exist "%PROJ%\package.json" (
  echo [HATA] Proje bulunamadi: %PROJ%
  echo Proje klasoru farkliysa bu dosyadaki PROJ satirini duzelt.
  pause
  exit /b 1
)
if not exist "%SRC%\src\components\City\carFlip.js" (
  echo [HATA] "dosyalar" klasoru bulunamadi. Bu .bat dosyasini v242-guncelleme klasorunun icinden calistir.
  pause
  exit /b 1
)
cd /d "%PROJ%"

echo.
echo [1/7] Surum kontrolu...
set "OK="
findstr /c:"export const BUILD = 241;" "src\lib\forceUpdate.js" >nul && set "OK=241"
findstr /c:"export const BUILD = 242;" "src\lib\forceUpdate.js" >nul && set "OK=242"
if not defined OK (
  echo [UYARI] Proje v241 degil.
  choice /c EH /m "Yine de devam edilsin mi? (E = evet, H = hayir)"
  if errorlevel 2 exit /b 1
) else (
  echo Tamam ^(projede v!OK!^).
)

echo.
echo [2/7] Dosyalar projeye kopyalaniyor...
xcopy "%SRC%\*" "%PROJ%" /E /I /Y /Q
if errorlevel 1 (
  echo [HATA] Kopyalama basarisiz.
  pause
  exit /b 1
)

echo.
echo [3/7] Testler...
call node --test "tests/city/*.test.mjs" "tests/ui/*.test.mjs"
if errorlevel 1 (
  echo [HATA] Testler gecmedi. Yayinlama durduruldu.
  pause
  exit /b 1
)
pushd functions
call node --test scripts/v151-jobs.test.mjs scripts/v154-kurye.test.mjs scripts/v157-far-jobs.test.mjs
if errorlevel 1 (
  popd
  echo [HATA] Meslek testleri gecmedi. Yayinlama durduruldu.
  pause
  exit /b 1
)
popd

echo.
echo [4/7] Derleme...
call npm run build
if errorlevel 1 (
  echo [HATA] Derleme basarisiz. Yayinlama durduruldu.
  pause
  exit /b 1
)

echo.
echo [5/7] RTDB kurali (araba kaydina "fl" alani)...
call firebase deploy --only database
if errorlevel 1 (
  echo Ilk deneme bitmedi, bir kez daha deneniyor...
  call firebase deploy --only database
  if errorlevel 1 (
    echo [HATA] RTDB kurali yuklenemedi. Commit / push YAPILMADI.
    echo Tekrar calistirabilirsin.
    pause
    exit /b 1
  )
)

echo.
echo [6/7] Commit...
git add -A
git commit -m "v242: carsi dukkanlarinda dugme, pist girisi tek parca yol, sehir ile park / karargah birlesimi, araba taklasi / ters kalma / inince yoluna devam, gercekci yerden kalkma"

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
echo  v242 yayinda. Oyuncular bosta iken sayfa bir kez yenilenir (minBuild 242).
echo ===============================================
pause
exit /b 0
