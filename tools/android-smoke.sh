#!/bin/bash
set -euo pipefail
trap 'adb logcat -d >evidence/logcat.txt; adb exec-out screencap -p >evidence/final.png; grep -Ei "chromium.*CONSOLE|AndroidRuntime.*Exception" evidence/logcat.txt | tail -30 || true' EXIT
adb install game.apk
# Android's own full screen hint would cover the game on first launch.
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell wm size 720x1280
adb shell wm density 220
# Open the app from cold several times: it has to reach the menu every time, not just once. Without a graphics chip the emulator needs about a minute each time.
stuck=0
for launch in 1 2 3 4 5 6; do
  adb shell am force-stop com.kuldeeprajora.mitti
  adb shell am start -W -n com.kuldeeprajora.mitti/.MainActivity >/dev/null
  began=$SECONDS; menu=
  while [ $((SECONDS-began)) -lt 240 ]; do
    sleep 3
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || continue
    if adb shell cat /sdcard/ui.xml | grep -q 'Open world'; then menu=1; break; fi
  done
  if [ -n "$menu" ]; then echo "Launch $launch: menu after $((SECONDS-began)) s"
  else echo "Launch $launch: STUCK"; stuck=$((stuck+1)); adb logcat -d | grep -a 'Still loading' | tail -1 || true; fi
done
[ "$stuck" = 0 ] || { echo "$stuck of 6 launches never reached the menu"; exit 1; }
settled(){ # "until" or "gone", text: true when the screen is already as wanted
  adb shell cat /sdcard/ui.xml >evidence/after.xml
  grep -q 'com.kuldeeprajora.mitti' evidence/after.xml || return 1
  if grep -q "$2" evidence/after.xml; then [ "$1" = until ]; else [ "$1" = gone ]; fi
}
touchbutton(){
  for i in {1..18}; do
    sleep 3
    # An earlier tap may land late: then the button is gone and nothing is left to press.
    if [ -n "${3:-}" ] && adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && settled "$3" "$4"; then return 7; fi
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
    if [ "$try" = 1 ]; then touchbutton "$1" "$2"
    else touchbutton "$1" "$2" "$3" "$4" || { [ $? = 7 ] && echo "OK: $1 worked, a little late"; return; }; fi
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
press 'Open world' menu until 'Got it'
press 'Got it' help gone 'Got it'
# The first story chapter opens by itself for a new player.
press 'Later' story gone 'Start chapter'
sleep 10
adb exec-out screencap -p >evidence/cab.png
touchbutton 'Camera' play
sleep 8
press 'Pause' outside until 'Resume'
press 'Resume' paused gone 'Resume'
