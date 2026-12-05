@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title Neon Sehir v244 yayinla
REM =====================================================================
REM  v244 - kripto makinesi alimi (sahte sayi / sunucuya gitmeyen alim duzeldi),
REM  sehir sohbeti sadece yakindakiler (40 m), Tepe Mahallesi mustakil ev bahcesinde "Evler" dugmesi.
REM  Proje v243 olmali (butun dosyalar kopyalanir).
REM  Kurallar / indeksler / fonksiyonlar DEGISMEDI (firebase deploy yok).
REM  Adimlar: kontrol -> kopyalama -> testler -> derleme -> commit -> push
REM =====================================================================
set "PROJ=%USERPROFILE%\Downloads\neon-sehir"
set "SRC=%~dp0dosyalar"
if not exist "%PROJ%\package.json" (
  echo [HATA] Proje bulunamadi: %PROJ%
  echo Proje klasoru farkliysa bu dosyadaki PROJ satirini duzelt.
  pause
  exit /b 1
)
if not exist "%SRC%\src\hooks\useMyFactory.js" (
  echo [HATA] "dosyalar" klasoru bulunamadi. Bu .bat dosyasini v244-guncelleme klasorunun icinden calistir.
  pause
  exit /b 1
)
cd /d "%PROJ%"

echo.
echo [1/6] Surum kontrolu...
set "OK="
findstr /c:"export const BUILD = 243;" "src\lib\forceUpdate.js" >nul && set "OK=243"
findstr /c:"export const BUILD = 244;" "src\lib\forceUpdate.js" >nul && set "OK=244"
if not defined OK (
  echo [UYARI] Proje v243 degil.
  choice /c EH /m "Yine de devam edilsin mi? (E = evet, H = hayir)"
  if errorlevel 2 exit /b 1
) else (
  echo Tamam ^(projede v!OK!^).
)

echo.
echo [2/6] Dosyalar projeye kopyalaniyor...
xcopy "%SRC%\*" "%PROJ%" /E /I /Y /Q
if errorlevel 1 (
  echo [HATA] Kopyalama basarisiz.
  pause
  exit /b 1
)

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
git commit -m "v244: kripto makinesi alimi duzeldi (sahte sayi, sunucuya gitmeyen alim), sehir sohbeti sadece yakindakiler (40 m), mustakil ev bahcesinde Evler dugmesi"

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
echo  v244 yayinda. Oyuncular bosta iken sayfa bir kez yenilenir (minBuild 244).
echo  Fonksiyon yuklemesi YOK.
echo ===============================================
pause
exit /b 0
