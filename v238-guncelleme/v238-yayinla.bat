@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title Neon Sehir v238 yayinla
REM =====================================================================
REM  v238 - aninda tepki veren islemler (yasakli madde, suphe, fabrika, kadro) + tek sira,
REM  paylasilan dinleyiciler (daha az Firestore okumasi), cete siparisinde dolu tir / hazir sepet,
REM  belediye meydani, pist zemininde ayak gomulmesi.
REM  Dosyalar projeye ZATEN yazildi (kopyalama yok).
REM  Fonksiyonlar / kurallar / indeksler DEGISMEDI: deploy YOK, sadece site (push).
REM  Adimlar: kontrol -> testler -> derleme -> commit -> push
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
echo [1/5] Dosyalar kontrol ediliyor...
set "BAD="
call :chk "public\\neon-flags.json" 373ed5497389bb9637e0350e2ac56de6cd40555cea2f36011bac79f9c82bc57e
call :chk "src\\components\\City\\CityScreen.jsx" e46776fdba2bde55149c6e39f34e662f050b2176274182b3c64f2cb77ab4b5a5
call :chk "src\\components\\City\\cityEngine.js" a532d7147903d5ee33a2a80e72f947ae669a23082727ea9d46ee274ae5bd99f3
call :chk "src\\components\\City\\world\\pist.js" 216bbff9699370d124eae59f269ad20f891be4729df807755e77a0767c8a831e
call :chk "src\\components\\City\\world\\roadsideGeo.js" 6ef4d4a3ea07c5072b8dd4145ba15b698a4d48eb22d9c1b955ecf52a65b38d33
call :chk "src\\components\\City\\world\\venues.js" 0fda799c1a8d6f418ade680df464521f22e9edbbf9ea6d051a51ad56f07397c6
call :chk "src\\components\\FactoryScreen\\FactoryScreen.jsx" 8d06354b831cb5f12f5f95d4c0afaa3eb9d5cdf64691b37d86c49bfca38644f6
call :chk "src\\components\\FutbolScreen\\FutbolKadro.jsx" 55a82bb96fded2486e9744dfe99f1b056ba6500c57037097e70d1e088aeb4ef9
call :chk "src\\components\\Gangs\\tabs\\TradeTab.jsx" baf7799c45bed8ff69427a8cff5e175625d91a8b10af7ff0fa466198a3c41098
call :chk "src\\components\\MekanlarScreen\\SuspicionTab.jsx" 834875c6d9bd80ef447b2d8e378c200928c4adb63799badf23e012e482af312c
call :chk "src\\components\\ParkWorldScreen\\ParkWorldScreen.jsx" b0ce9753d6b10eb5d386427aa5766f82c3883b82cf3a9a41a7f3a681f416aec9
call :chk "src\\components\\ShadyDeal\\ShadyDealPanel.jsx" 7570a0df66d61936e449e59c9cbe691baee8e5361fa09d3d7811bcfd940b5ac4
call :chk "src\\components\\Venue3D\\venueParts.jsx" 70d72f0852749bc99b1545e22d9b1a5fd4e83b20a10e5cdef26890bbc83b9db7
call :chk "src\\hooks\\useDailyActions.js" dcb6af80d8778ca3cd2a811f4d94d1d027ef35a16e5382cf869ef17450685e2d
call :chk "src\\hooks\\useInventory.js" b50d9ffaa5e87aa1f49474822643f262c82ce6fcd0c606eff244705fc80636e4
call :chk "src\\hooks\\useMyFactory.js" bba1faf4b2d2090dd670dfc4ad68c9db502edf45295a4c160b9d91b417c07d25
call :chk "src\\hooks\\useMyFutbolTeam.js" a70e92dd195ae7c1d261bc59a93197b67a4669d0aab0b8d92fa6185682f0e207
call :chk "src\\hooks\\usePlayer.js" 8691de2e641a8e231144c2184f40ef930727a98c4138643a4e5949e0eaa9330f
call :chk "src\\hooks\\useVehicles.js" 5c0b8c8af9706c82d74d794eb37fafffdf4f786f9201f4582b771066cdec159c
call :chk "src\\hooks\\useWeapons.js" 9bbf43295fa834c6937e9a46c38913ff8581c21ef5dfd79acf3f524536fcf70b
call :chk "src\\lib\\forceUpdate.js" 9aedd828a97024920f595c33abc13f2a5ad2623fa4748ce6639563e9b8039cb1
call :chk "src\\services\\gameActions.js" ae63bdc1a3ee6791a6fa4e0bd85ef2610fbb3b734dbf8325ee3132bb45337e2f
call :chk "docs\\v238-guncelleme.md" ef6868eddbf3228282aac5176758aee898517089ac204d7fdd6e737547390c33
call :chk "src\\lib\\fastActions.js" 1e412b462f893cf1c80da6509af3ef55e98cf42cd90f64ea39f6e6d107b6858e
call :chk "src\\lib\\optimistic.js" bd959a51508e94d130f047e15783d8676996373dc5e231f43a7632eb314163f9
call :chk "src\\lib\\sharedLive.js" b532e317be1c481fde498a9237b7c28d20c90cc9bc6789f045bbd96741f046fd
call :chk "tests\\ui\\v238-optimistic.test.mjs" b6fdadc2bd9e30c2efb2fe0b421a426efb48ae9825dfefb0fc00fa297a870f9e
call :chk "docs\\v238-guncelleme.md" ef6868eddbf3228282aac5176758aee898517089ac204d7fdd6e737547390c33
if defined BAD (
  echo.
  echo [UYARI] Yukaridaki dosyalar v238 halinden farkli ^(sonradan degistirilmis olabilir^).
  choice /c EH /m "Yine de devam edilsin mi? (E = evet, H = hayir)"
  if errorlevel 2 exit /b 1
) else (
  echo Tamam.
)

echo.
echo [2/5] Testler...
call node --test "tests/city/*.test.mjs" "tests/ui/*.test.mjs"
if errorlevel 1 (
  echo [HATA] Testler gecmedi. Yayinlama durduruldu.
  pause
  exit /b 1
)

echo.
echo [3/5] Derleme...
call npm run build
if errorlevel 1 (
  echo [HATA] Derleme basarisiz. Yayinlama durduruldu.
  pause
  exit /b 1
)

echo.
echo [4/5] Commit...
git add -A
git commit -m "v238: aninda tepki (iyimser katman + tek sira: yasakli madde, suphe, fabrika, kadro), paylasilan dinleyiciler (envanter, gunluk, arac, silah), fabrika makine sayimi tek okuma, cete siparisinde dolu tir listeden duser + hazir sepet, belediye meydani, pist zemininde ayak"

echo.
echo [5/5] Push (Cloudflare yayina alir)...
git push
if errorlevel 1 (
  echo [HATA] Push basarisiz. Internet / GitHub girisini kontrol edip "git push" calistir.
  pause
  exit /b 1
)
echo.
echo ===============================================
echo  v238 yayinda. Oyuncular bosta iken sayfa bir kez yenilenir (minBuild 238).
echo  Fonksiyon yuklemesi YOK.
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
