@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title Neon Sehir v240 yayinla
REM =====================================================================
REM  v240 - organik Neon Sehir (v239 dahil) + yeni dis cepheler + duzeltmeler:
REM  parka / karargahlara gecis, belediye dusmesi, araba cagirma, asfalt yariklari, cimler,
REM  cardak / piknik oturma, motor galerisi kapisi, otoyol gecisi, fotograf NaN hatasi.
REM  Proje v238 ya da v239 olabilir (iki durumda da butun dosyalar kopyalanir).
REM  Fonksiyon: shopAction (meslek isleri). Kurallar / indeksler degismedi.
REM  Adimlar: kontrol -> kopyalama -> testler -> derleme -> fonksiyon -> commit -> push
REM =====================================================================
set "PROJ=%USERPROFILE%\Downloads\neon-sehir"
set "SRC=%~dp0dosyalar"
if not exist "%PROJ%\package.json" (
  echo [HATA] Proje bulunamadi: %PROJ%
  echo Proje klasoru farkliysa bu dosyadaki PROJ satirini duzelt.
  pause
  exit /b 1
)
if not exist "%SRC%\src\components\City\organik\venueSkins.js" (
  echo [HATA] "dosyalar" klasoru bulunamadi. Bu .bat dosyasini v240-guncelleme klasorunun icinden calistir.
  pause
  exit /b 1
)
cd /d "%PROJ%"

echo.
echo [1/7] Surum kontrolu...
set "OK="
findstr /c:"export const BUILD = 238;" "src\lib\forceUpdate.js" >nul && set "OK=238"
findstr /c:"export const BUILD = 239;" "src\lib\forceUpdate.js" >nul && set "OK=239"
findstr /c:"export const BUILD = 240;" "src\lib\forceUpdate.js" >nul && set "OK=240"
if not defined OK (
  echo [UYARI] Proje v238 / v239 degil. Bu guncelleme v238-v239 uzerine hazirlandi.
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
echo [5/7] Firebase fonksiyonu (shopAction - meslek isleri yeni harita)...
call firebase deploy --only functions:shopAction
if errorlevel 1 (
  echo Ilk deneme bitmedi, bir kez daha deneniyor...
  call firebase deploy --only functions:shopAction
  if errorlevel 1 (
    echo [HATA] Fonksiyon yuklenemedi. Commit / push YAPILMADI.
    echo Tekrar calistirabilirsin.
    pause
    exit /b 1
  )
)

echo.
echo [6/7] Commit...
git add -A
git commit -m "v240: yeni dis cepheler (casino, belediye, camii, karakol, netkafe, spor, banka, haber, stadyum), parka ve karargahlara gecis, belediye dusmesi, arac cagirma, asfalt yariklari, yeni cimler, cardak / piknik oturma, motor galerisi kapisi, otoyol gecisi, fotograf NaN"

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
echo  v240 yayinda. Oyuncular bosta iken sayfa bir kez yenilenir (minBuild 240).
echo ===============================================
pause
exit /b 0
