#!/bin/sh
# Starts THOR through X11 (XWayland on Wayland desktops): Wayland does not let an app place its windows or read the cursor position.
D=$(dirname "$(readlink -f "$0")")
if [ ! -u "$D/chrome-sandbox" ] && command -v unshare >/dev/null && ! unshare -Ur true 2>/dev/null; then
  M="THOR needs its sandbox enabled once. Run in a terminal:
sudo chown root:root '$D/chrome-sandbox' && sudo chmod 4755 '$D/chrome-sandbox'"
  echo "$M" >&2; command -v notify-send >/dev/null && notify-send THOR "$M"; exit 1
fi
exec "$D/thor-bin" --ozone-platform=x11 "$@"
