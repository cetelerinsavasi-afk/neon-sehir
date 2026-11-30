@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title Neon Sehir v236 yayinla
REM =====================================================================
REM  v236 - giristeki ilk ~20 sn takilmasi, sehir disi benzinlikler birlesik, sade sus arabalari,
REM  Kervankent parsel parsel. v232 - v235'i de icerir (bolgeler, yerde yatarken fotograf, nehir agzi, renkler).
REM  Adimlar: kontrol -> kopyala -> testler -> derleme -> fonksiyon (cityAction) -> commit -> push
REM  Kurallar / indeksler DEGISMEDI. Sadece cityAction fonksiyonu yuklenir (v235 fotograf; yukluyse ayni kalir).
REM  Kontrol: hedef dosyalar v231 - v235 disinda bir halde ise HICBIR SEY kopyalanmaz.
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
call :chk "src\components\City\cityEngine.js" 0578e5760ea443f88bb0ef57c11ac41dc40cbbbb467771e461c549f86b047bf8 ae7d6974d8fa6eb4d36fdcfbe876a806151b048ede46501d9e99eba11112d6a0 a41fb66f57a0797d3ad5133d20e88c218326381717ce97bb80d49d314e349432 aa5d9cabf632bcaa233e71bd53d7be435bea764fc28db39279ad111195de0bb0 baf1dd09f1dd4931ef790dd9d78823d1e650e541c4350912f0b03b82f74d162b
call :chk "src\components\City\world\outerWorld.js" 73033c6794ed10996decba9e9186c888bab1f9584ac1ec16cd98bc8bb51ce514 d365bdf3b38761b063d21eb68f450a7fc9d82549770ff02030f2ac6fcd6dfb2f d365bdf3b38761b063d21eb68f450a7fc9d82549770ff02030f2ac6fcd6dfb2f d365bdf3b38761b063d21eb68f450a7fc9d82549770ff02030f2ac6fcd6dfb2f 2cd9aef95f228cbb7090af75638802fb1c3d0d6cdd7b8fc311903ff2388c10e6
call :chk "src\components\City\vehicles.js" d3711d6f2bf64c8c5813de73edf1e4f4aba39323e2d61d2de81ff4915e869712 dcc051d7775630fbeb92465781211bd8feace16705941b567807d14dc24cfef2 8161eb7c4b0f1bd8a8d459257ab5e45413f7951b54c07d85bd87160c6adb69b6 8161eb7c4b0f1bd8a8d459257ab5e45413f7951b54c07d85bd87160c6adb69b6 8161eb7c4b0f1bd8a8d459257ab5e45413f7951b54c07d85bd87160c6adb69b6
call :chk "src\components\HouseScreen\houseCatalog.js" 06bbdcd2fd517d2fdc11ce45f7d9415a77fbbbbc43a31fa6aef407525bb7758b 2944b76a3c128c9d21706d2fb8d817a037e5476994f399e71308e5acff480160 2944b76a3c128c9d21706d2fb8d817a037e5476994f399e71308e5acff480160 2944b76a3c128c9d21706d2fb8d817a037e5476994f399e71308e5acff480160 2944b76a3c128c9d21706d2fb8d817a037e5476994f399e71308e5acff480160
call :chk "src\lib\forceUpdate.js" 17626ee243186cbea64ca235d0a1df3d003c22d1d7de04aed356b1df7ab68cee 3954ffe537f4cc44996005fca28400a64bd2bdb39fe4adb1d2f48583ac078692 71c8c47afe7739ac492b998ea480c7f8c3c70ff8c62ac21b22a0b8ce4043d2f6 4930975956e5a7fd4a0bfd750796edac1edbf8a0b36e6da42d64bfe21dcaa668 f577e163198e90cd41e6340683cfaaadcdbcc1e8b8f9581c748d84ac33c958ac
call :chk "public\neon-flags.json" 38ac83aaa581b86d296df4aa5537b1d3d821edf95af4b7e5bbe2e2b340586905 632003a691ad2eb0b0b101448e562e9cc84d6ac603865507f0b0ec3a5b121d1f 3c6ee0dfb5099a83f789de903d94a4aa2cc4d7a4a9d2d66fd2229c7360de52ec a0726a09fd365fa11ac920256b475a720d640bfd34e7a89021a73c6dac44e31e c930529fb0e444414c13ef952f46351f21755907f4663ae6da90d244e61305a4
call :chk "src\components\City\CityPhoto.jsx" 053a46ca5258e9bafc958a29f42a0def5e45bbe28318466527c10b1bf04bd2c4 053a46ca5258e9bafc958a29f42a0def5e45bbe28318466527c10b1bf04bd2c4 076ff163dedb9aa52d57cc687010bb850b1b60649d9d905e38c9a099af555519 076ff163dedb9aa52d57cc687010bb850b1b60649d9d905e38c9a099af555519 77f40e420c4cd2d766d81367589d2374315d22b56dfb58d2767bc14e37795afc
call :chk "src\components\City\HeistVideo.jsx" 8d904ec44622283af4436fc01a144e5f0d4e2fdb4d9bd5db77cfbbc8a0463ee7 8d904ec44622283af4436fc01a144e5f0d4e2fdb4d9bd5db77cfbbc8a0463ee7 986278b31a0f985b0c9ba9a4de41fe25a84fad93632ec5b408ade096fd194d91 986278b31a0f985b0c9ba9a4de41fe25a84fad93632ec5b408ade096fd194d91 ddcce8ef96b7f398dcf803fd0a8391cf3120faaf7882387d1d36836e4a0edecd
call :chk "src\components\City\world\animals.js" 8d188b1d98eba7fd19d43a5656f6225acd11c0129c4d5dbdb32e4055d4dd1340 8d188b1d98eba7fd19d43a5656f6225acd11c0129c4d5dbdb32e4055d4dd1340 4d47872966f7ffacec1892d223b52c23defd76aa4b46610e7962974b35b3331a 4d47872966f7ffacec1892d223b52c23defd76aa4b46610e7962974b35b3331a 4d47872966f7ffacec1892d223b52c23defd76aa4b46610e7962974b35b3331a
call :chk "src\components\City\stadium.js" 371e4e7af52505ea638bcafa9d7151e501aceaa29718b93752449e1a093de391 371e4e7af52505ea638bcafa9d7151e501aceaa29718b93752449e1a093de391 371e4e7af52505ea638bcafa9d7151e501aceaa29718b93752449e1a093de391 4b045ef9364b864be93514f87b78803ef856d49dcf3a16cf3839f470d306f8b3 4b045ef9364b864be93514f87b78803ef856d49dcf3a16cf3839f470d306f8b3
call :chk "src\components\City\CityScreen.jsx" 0e214a58e5170ac1acbc653bf152a14e0dd385672a32fe0480ed1c4fcde65629 0e214a58e5170ac1acbc653bf152a14e0dd385672a32fe0480ed1c4fcde65629 0e214a58e5170ac1acbc653bf152a14e0dd385672a32fe0480ed1c4fcde65629 0e214a58e5170ac1acbc653bf152a14e0dd385672a32fe0480ed1c4fcde65629 4bbc196f622ef3b8f92f2955548d97b2bbe4603ddfc1297eaf04546512e092b4
call :chk "src\components\City\cityExtras.js" f569fb74d0ac93143582e4fa93b27e9c0c7e48ee3033c8b9770f3e6411a03269 f569fb74d0ac93143582e4fa93b27e9c0c7e48ee3033c8b9770f3e6411a03269 f569fb74d0ac93143582e4fa93b27e9c0c7e48ee3033c8b9770f3e6411a03269 f569fb74d0ac93143582e4fa93b27e9c0c7e48ee3033c8b9770f3e6411a03269 664ec94b53b543eb12c113d5402019e7fafca3a81fb4de9d2dc4104ee6100a10
call :chk "src\components\City\world\roadside.js" 3f8097a7effaeb9a668e290e4b17ad7d207d096b86481dd08a1f6ec77b40f2ec 3f8097a7effaeb9a668e290e4b17ad7d207d096b86481dd08a1f6ec77b40f2ec 3f8097a7effaeb9a668e290e4b17ad7d207d096b86481dd08a1f6ec77b40f2ec 3f8097a7effaeb9a668e290e4b17ad7d207d096b86481dd08a1f6ec77b40f2ec b93cf7a4506db8d31d7415514b3656761f063308f585b452093c5a5d141afce0
call :chk "src\components\City\world\world.js" dcddb4c7bff5fb47a3c5f81beaaa0308f224464c959bc23957e4cb304c33bffe dcddb4c7bff5fb47a3c5f81beaaa0308f224464c959bc23957e4cb304c33bffe dcddb4c7bff5fb47a3c5f81beaaa0308f224464c959bc23957e4cb304c33bffe dcddb4c7bff5fb47a3c5f81beaaa0308f224464c959bc23957e4cb304c33bffe 7d0925df3b1dbd6557cb9681bdf0aad699c2de38fb45fbaa63466828dbadb078
call :chk "functions\cityPhoto.js" 3c62a2f93cea859896921c45afadd05f38b5b4f8181bf9c46330a8bfddce1325 3c62a2f93cea859896921c45afadd05f38b5b4f8181bf9c46330a8bfddce1325 3c62a2f93cea859896921c45afadd05f38b5b4f8181bf9c46330a8bfddce1325 3c62a2f93cea859896921c45afadd05f38b5b4f8181bf9c46330a8bfddce1325 b5e82c145289b7ea7d691bc11b483932d4187cb8ecb9f421feeec8c49ab2b1d1
call :chk "src\components\City\world\pist.js" 149506faf7bf5d97b6981fa768cd55955062488e51a355d448c6acbec1697ee7 149506faf7bf5d97b6981fa768cd55955062488e51a355d448c6acbec1697ee7 149506faf7bf5d97b6981fa768cd55955062488e51a355d448c6acbec1697ee7 149506faf7bf5d97b6981fa768cd55955062488e51a355d448c6acbec1697ee7 149506faf7bf5d97b6981fa768cd55955062488e51a355d448c6acbec1697ee7
call :chk "src\components\City\world\town.js" 7f28e717ccec0e0dac1f7bb44f06aea9dfa635efc9a3bdcee4b730a4de51a0f1 7f28e717ccec0e0dac1f7bb44f06aea9dfa635efc9a3bdcee4b730a4de51a0f1 7f28e717ccec0e0dac1f7bb44f06aea9dfa635efc9a3bdcee4b730a4de51a0f1 7f28e717ccec0e0dac1f7bb44f06aea9dfa635efc9a3bdcee4b730a4de51a0f1 7f28e717ccec0e0dac1f7bb44f06aea9dfa635efc9a3bdcee4b730a4de51a0f1
call :chk "src\components\HouseScreen\houseCatalogV92.js" 8a5a9aa063c1a8a93fed99946a1b58e595c1011767855d82e0bc9ad43d2876da 8a5a9aa063c1a8a93fed99946a1b58e595c1011767855d82e0bc9ad43d2876da 8a5a9aa063c1a8a93fed99946a1b58e595c1011767855d82e0bc9ad43d2876da 8a5a9aa063c1a8a93fed99946a1b58e595c1011767855d82e0bc9ad43d2876da 8a5a9aa063c1a8a93fed99946a1b58e595c1011767855d82e0bc9ad43d2876da
if defined BAD (
  echo.
  echo [DUR] Yukaridaki dosyalar beklenmeyen bir halde ^(v231 - v235 disinda degismis^).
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
echo [3/7] Testler (bolge testi ~20 sn surer)...
call node --test "tests/city/*.test.mjs" "tests/ui/*.test.mjs" "functions/scripts/v235-photo-rg.test.mjs" "functions/scripts/v147-cityphoto.test.mjs"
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
echo [5/7] Firebase fonksiyonu (cityAction: yerde yatarken fotograf)...
call firebase deploy --only functions:cityAction
if errorlevel 1 (
  echo Ilk deneme bitmedi, bir kez daha deneniyor...
  call firebase deploy --only functions:cityAction
  if errorlevel 1 (
    echo [HATA] Fonksiyon yuklenemedi. Commit / push YAPILMADI.
    echo Tekrar calistirabilirsin: dosyalar zaten kopyalandi.
    pause
    exit /b 1
  )
)

echo.
echo [6/7] Commit...
git add -A
git commit -m "v236: giristeki takilma (yakin bolgeler sakin anda), sehir disi benzinlikler birlesik, sade sus arabalari ve market urunleri, Kervankent parsel parsel | v235: bolgeler (Kervankent, pist, benzinlikler, dinlenme yaklasinca / isinlaninca kurulur - acilis ve bellek hafifler), yerde yatarken fotograf, nehir agzinda su, uzak bina renkleri | v234: uzak binalar sade model | v233: uyuyan nesneler, uzak dokular | v232: uzak sehir, yuvarlak kutular"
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
echo  v236 yayinda. Oyuncular bosta iken sayfa bir kez yenilenir (minBuild 236).
echo  Bir cihazda sorun olursa tarayici konsolunda:
echo    localStorage.setItem('neon.noLazy','1')      bolgeler kapanir (hepsi acilista kurulur)
echo    localStorage.setItem('neon.noSleep','1')     uyuyan nesneler kapanir
echo    localStorage.setItem('neon.noTexPark','1')   doku park kapanir
echo    localStorage.setItem('neon.noFar','1')       uzak sehir kapanir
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
if /i "!H!"=="%~6" goto :eof
echo   DEGISMIS: %~1
set "BAD=1"
goto :eof
