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
# The software-drawn emulator can take seconds per frame and lose a tap. Every tap must change the screen, so check and repeat.
press(){ # button, photo name, "until" or "gone", text to look for
  for try in 1 2 3 4 5; do
    touchbutton "$1" "$2"
    for wait in 1 2 3 4; do
      sleep 4
      adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || continue
      adb shell cat /sdcard/ui.xml >evidence/after.xml
      grep -q 'com.kuldeeprajora.mitti' evidence/after.xml || continue
      if grep -q "$4" evidence/after.xml; then found=until; else found=gone; fi
      if [ "$found" = "$3" ]; then echo "OK: $1 worked on tap $try"; return; fi
    done
    echo "Tap $try on $1 changed nothing yet"
  done
  echo "$1 never worked"; exit 1
}
press 'Stop the leak' menu until 'Got it'
press 'Got it' help gone 'Got it'
sleep 10
adb exec-out screencap -p >evidence/cab.png
touchbutton 'Camera' play
sleep 8
press 'Pause' outside until 'Resume'
press 'Resume' paused gone 'Resume'
