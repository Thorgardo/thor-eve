#!/usr/bin/env bash
# Runs the real app against a local fake map (test/mock.js). Linux, needs xvfb and curl.
# zKillboard and ESI data come from the live public sites. Screenshots land in $OH_OUT.
cd "$(dirname "$0")/.." || exit 1; T=$(mktemp -d); B=http://127.0.0.1:8123
export OH_SYSTEMS="$(cat test/systems.json)" OH_OUT="${OH_OUT:-$T/shots}" OH_USERDATA="$T/ud" OH_FAST=1 OH_IMG=$B/img OH_APEX=$B/apex OH_WHO=$B/who OH_DSCAN=$B/ds OH_ZKB=$B/zk OH_ESI=$B/esi OH_R2Z2=$B OH_TEST="$PWD/test/scout.js"
mkdir -p "$OH_OUT" "$OH_USERDATA"; node test/mock.js & M=$!; trap 'kill $M' EXIT; sleep 1
env -u HTTPS_PROXY -u HTTP_PROXY -u https_proxy -u http_proxy timeout 480 xvfb-run -a -s '-screen 0 1600x1000x24' node_modules/.bin/electron . --no-sandbox --disable-gpu 2>&1 | grep -v 'ERROR:\|dbus' | tee "$T/log"
echo "passed: $(grep -c '^OK' "$T/log"), screenshots: $OH_OUT"; ! grep -q '^FAIL' "$T/log"
