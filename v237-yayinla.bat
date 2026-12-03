@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title Neon Sehir v237 yayinla
REM =====================================================================
REM  v237 - cami minderleri, cete / polis savas hatirlatmasi ayri, belediye ve pist girisinde
REM  ayak gomulmesi, gokyuzu fotografi, menajer paneli + menajer 3 gun kurali duzeltmesi.
REM  Dosyalar projeye ZATEN yazildi (kopyalama yok).
REM  Adimlar: kontrol -> testler -> derleme -> fonksiyonlar -> commit -> push
REM  Kurallar / indeksler DEGISMEDI. Sadece futbol fonksiyonlari + cronTick yuklenir
REM  (19:00 futbol gunu cronTick icinde calisir - 3 gun kurali duzeltmesi orada).
REM =====================================================================
set "PROJ=%USERPROFILE%\Downloads\neon-sehir"
if not exist "%PROJ%\package.json" (
  echo [HATA] Proje bulunamadi: %PROJ%
  echo Proje klasoru farkliysa bu dosyadaki PROJ satirini duzelt.
  pause
  exit /b 1
)
cd /d "%PROJ%"

echo.
echo [1/6] Dosyalar kontrol ediliyor...
set "BAD="
call :chk "src\\components\\City\\cityEngine.js" 50fdd96b2afe9bcd13da837f3e459996bf8f9a1c7a15c69db7add5fc21bc58a6
call :chk "src\\components\\City\\world\\layouts.js" 1b4e2c39d39043cf485916c7eef14c2bbbbb10e49f154caec812969b11a7cd3e
call :chk "src\\components\\City\\world\\roadsideGeo.js" 4c118fe2aeec6e5afef7070369202cc8aad865c9124c46fce15d724133946257
call :chk "src\\components\\City\\world\\venues.js" 8661dc59216c875482163aa5d3c42eb97260ff486eea2f6b9f84535d4a1cf49d
call :chk "src\\components\\FutbolScreen\\FutbolMenajer.jsx" 479af2e81e66a8577cd78c1407744fcf615510ca14212722812f5e1df24f774c
call :chk "src\\components\\FutbolScreen\\FutbolMenajer.css" 677f240fbc637f96f80e52188890e082d246fda6c51c1928f66915860b829852
call :chk "src\\components\\Gangs\\alerts.jsx" 1a9f6f318b7a7dc3491c3e8149367c68b836fe1b68e1d1400c5e520d1129d60d
call :chk "src\\components\\OnboardingPanel\\OnboardingPanel.jsx" 51d6e84de9278abd41f61151004e42dc544ce31bbe99d20444397868790545f6
call :chk "src\\components\\OnboardingPanel\\OnboardingPanel.css" 42a15e60b9c57dc9e0ff8de234d1d89d09f5b4ada2dd1c35cb450f02afe1fe7b
call :chk "src\\hooks\\useOnboarding.js" b2b0ac6449a97680170a97f3382867af3368c7a2cb9486c529f7872f9e80bf18
call :chk "functions\\index.js" 37ad6719a0d3948a835924e5b095518d15e8619b7eb48d0758523aae21d0272f
call :chk "src\\lib\\forceUpdate.js" 15fc123f4e201cfaa5221e66a11eae29c5e3a8803193965efb0aa181bc6a0b14
call :chk "public\\neon-flags.json" d7846dcd4fd48b541e3d32c9a84ac9d54f9ce44f48f665362d6059d3b6ad5e00
if defined BAD (
  echo.
  echo [UYARI] Yukaridaki dosyalar v237 halinden farkli ^(sonradan degistirilmis olabilir^).
  choice /c EH /m "Yine de devam edilsin mi? (E = evet, H = hayir)"
  if errorlevel 2 exit /b 1
) else (
  echo Tamam.
)

echo.
echo [2/6] Testler...
call node --test "tests/city/*.test.mjs" "tests/ui/*.test.mjs" "functions/scripts/v235-photo-rg.test.mjs" "functions/scripts/v147-cityphoto.test.mjs"
if errorlevel 1 (
  echo [HATA] Testler gecmedi. Yayinlama durduruldu.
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
echo [4/6] Firebase fonksiyonlari (menajer 3 gun kurali, kasadan cekim SMS'i)...
call firebase deploy --only functions:cronTick,functions:setFutbolLineup,functions:addFutbolTraining,functions:removeFutbolTraining,functions:payFutbolTrainingSlot,functions:assignFutbolDoctor,functions:cancelFutbolDoctor,functions:buyFutbolPlayer,functions:instantSellFutbolPlayer,functions:listFutbolPlayerForSale,functions:cancelFutbolPlayerListing,functions:donateFutbolTreasury,functions:withdrawFutbolTreasury20Percent,functions:fireFutbolManager,functions:resignFutbolManager,functions:applyFutbolManager,functions:respondFutbolManagerApplication,functions:respondSponsorshipOffer,functions:upgradeFutbolStadium,functions:setFutbolTicketPrice,functions:sellFutbolTeam,functions:seedFutbolWorld,functions:runFutbolBotPlayerBoostNow
if errorlevel 1 (
  echo Ilk deneme bitmedi, bir kez daha deneniyor...
  call firebase deploy --only functions:cronTick,functions:setFutbolLineup,functions:addFutbolTraining,functions:removeFutbolTraining,functions:payFutbolTrainingSlot,functions:assignFutbolDoctor,functions:cancelFutbolDoctor,functions:buyFutbolPlayer,functions:instantSellFutbolPlayer,functions:listFutbolPlayerForSale,functions:cancelFutbolPlayerListing,functions:donateFutbolTreasury,functions:withdrawFutbolTreasury20Percent,functions:fireFutbolManager,functions:resignFutbolManager,functions:applyFutbolManager,functions:respondFutbolManagerApplication,functions:respondSponsorshipOffer,functions:upgradeFutbolStadium,functions:setFutbolTicketPrice,functions:sellFutbolTeam,functions:seedFutbolWorld,functions:runFutbolBotPlayerBoostNow
  if errorlevel 1 (
    echo [HATA] Fonksiyonlar yuklenemedi. Commit / push YAPILMADI.
    echo Tekrar calistirabilirsin.
    pause
    exit /b 1
  )
)

echo.
echo [5/6] Commit...
git add -A
git commit -m "v237: cami minderleri rahleye donuk, cete / polis savas hatirlatmasi ayri (sadece biri uyarisi), belediye revaki ve pist girisi asfaltinda ayak gomulmesi, gokyuzu fotografinda kubbe, menajer paneli yeni tasarim (tek Kasadan Para Cek, bagista cuzdan), menajer 3 gun kurali: 19:00 sonrasi islemler sayilmiyordu"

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
echo  v237 yayinda. Oyuncular bosta iken sayfa bir kez yenilenir (minBuild 237).
echo  Haksiz gorevden alinan menajerin cezasi: Futbol ^> Takimim ^> Menajer ^> Cezali Menajerler ^> X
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
echo   DEGISMIS: %~1
set "BAD=1"
goto :eof
