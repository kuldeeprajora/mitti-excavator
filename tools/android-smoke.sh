#!/bin/bash
set -euo pipefail
trap 'adb logcat -d >evidence/logcat.txt; adb exec-out screencap -p >evidence/final.png; grep -Ei "chromium.*CONSOLE|AndroidRuntime.*Exception" evidence/logcat.txt | tail -30 || true' EXIT
adb install game.apk
# Android's own full screen hint would cover the game on first launch.
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell wm size 720x1280
adb shell wm density 220
adb shell am start -W -n com.kuldeeprajora.mitti/.MainActivity
touchbutton(){
  for i in {1..18}; do
    sleep 3
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null || continue
    adb pull /sdcard/ui.xml evidence/ui.xml >/dev/null
    point=$(python3 - "$1" <<'PY'
import xml.etree.ElementTree as ET,re,sys
for node in ET.parse('evidence/ui.xml').iter('node'):
    if sys.argv[1] in (node.get('text','')+node.get('content-desc','')):
        a,b,c,d=map(int,re.findall(r'\d+',node.get('bounds')))
        print((a+c)//2,(b+d)//2)
        break
PY
)
    if [ -n "$point" ]; then
      echo "Tap $1 at $point"
      adb exec-out screencap -p >"evidence/$2.png"
      adb shell input tap $point
      return
    fi
  done
  head -c 1500 evidence/ui.xml
  exit 1
}
touchbutton 'Stop the leak' menu
touchbutton 'Got it' help
sleep 20
adb exec-out screencap -p >evidence/cab.png
touchbutton 'Camera' play
sleep 8
# The software-drawn emulator can take many seconds per frame and lose a tap, so ask for Pause again if needed.
touchbutton 'Pause' outside
for i in 1 2 3 4; do
  sleep 10
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null || continue
  if adb shell cat /sdcard/ui.xml | grep -q 'Resume'; then break; fi
  touchbutton 'Pause' outside
done
touchbutton 'Resume' paused
sleep 2
