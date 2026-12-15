#!/usr/bin/env bash
set -euo pipefail

# Build OpenWrt / ImmortalWrt 25.12 noarch APK packages for
# luci-theme-flclash and luci-app-flclash using host `apk mkpkg`.
#
# Usage:
#   ./scripts/build-apk.sh <version> [apk_bin] [out_dir]
# Example:
#   ./scripts/build-apk.sh 0.1.0 /home/build/immortalwrt/staging_dir/host/bin/apk dist

VERSION="${1:-0.1.0}"
VERSION="${VERSION#v}"
APK_BIN="${2:-apk}"
OUT_DIR="${3:-dist}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$OUT_DIR"

# 1. Stage luci-theme-flclash
THEME_STAGE="$WORK/theme"
mkdir -p \
  "$THEME_STAGE/www/luci-static/flclash" \
  "$THEME_STAGE/www/luci-static/resources" \
  "$THEME_STAGE/usr/share/ucode/luci/template/themes/flclash" \
  "$THEME_STAGE/etc/uci-defaults"

cp -R "$ROOT/luci-theme-flclash/htdocs/luci-static/flclash/." \
  "$THEME_STAGE/www/luci-static/flclash/"
cp "$ROOT/luci-theme-flclash/htdocs/luci-static/resources/menu-flclash.js" \
  "$THEME_STAGE/www/luci-static/resources/menu-flclash.js"
cp "$ROOT/luci-theme-flclash/ucode/template/themes/flclash/"*.ut \
  "$THEME_STAGE/usr/share/ucode/luci/template/themes/flclash/"
install -m 0755 \
  "$ROOT/luci-theme-flclash/root/etc/uci-defaults/30_luci-theme-flclash" \
  "$THEME_STAGE/etc/uci-defaults/30_luci-theme-flclash"

THEME_APK="$OUT_DIR/luci-theme-flclash-${VERSION}-r1.apk"
"$APK_BIN" mkpkg \
  --info "name:luci-theme-flclash" \
  --info "version:${VERSION}-r1" \
  --info "arch:noarch" \
  --info "description:FlClash Material You Theme for LuCI" \
  --info "license:GPL-3.0-or-later" \
  --info "url:https://github.com/yanjinbin/luci-theme-flclash" \
  --info "depends:luci-base" \
  --files "$THEME_STAGE" \
  --output "$THEME_APK"

# 2. Stage luci-app-flclash
APP_STAGE="$WORK/app"
mkdir -p \
  "$APP_STAGE/www/luci-static/resources/flclash" \
  "$APP_STAGE/www/luci-static/resources/view/flclash" \
  "$APP_STAGE/etc/config" \
  "$APP_STAGE/usr/libexec/rpcd" \
  "$APP_STAGE/usr/share/luci/menu.d" \
  "$APP_STAGE/usr/share/rpcd/acl.d"

cp "$ROOT/luci-app-flclash/htdocs/luci-static/resources/flclash/dashboard.css" \
  "$APP_STAGE/www/luci-static/resources/flclash/dashboard.css"
cp "$ROOT/luci-app-flclash/htdocs/luci-static/resources/view/flclash/"*.js \
  "$APP_STAGE/www/luci-static/resources/view/flclash/"
cp "$ROOT/luci-app-flclash/root/etc/config/flclash" \
  "$APP_STAGE/etc/config/flclash"
install -m 0755 \
  "$ROOT/luci-app-flclash/root/usr/libexec/rpcd/luci.flclash" \
  "$APP_STAGE/usr/libexec/rpcd/luci.flclash"
install -m 0755 \
  "$ROOT/luci-app-flclash/root/usr/libexec/flclash-nat.uc" \
  "$APP_STAGE/usr/libexec/flclash-nat.uc"
cp "$ROOT/luci-app-flclash/root/usr/share/luci/menu.d/luci-app-flclash.json" \
  "$APP_STAGE/usr/share/luci/menu.d/luci-app-flclash.json"
cp "$ROOT/luci-app-flclash/root/usr/share/rpcd/acl.d/luci-app-flclash.json" \
  "$APP_STAGE/usr/share/rpcd/acl.d/luci-app-flclash.json"

APP_APK="$OUT_DIR/luci-app-flclash-${VERSION}-r1.apk"
"$APK_BIN" mkpkg \
  --info "name:luci-app-flclash" \
  --info "version:${VERSION}-r1" \
  --info "arch:noarch" \
  --info "description:FlClash Live Network Dashboard for LuCI" \
  --info "license:GPL-3.0-or-later" \
  --info "url:https://github.com/yanjinbin/luci-theme-flclash" \
  --info "depends:luci-base rpcd ucode ucode-mod-fs ucode-mod-ubus ucode-mod-socket" \
  --files "$APP_STAGE" \
  --output "$APP_APK"

(
  cd "$OUT_DIR"
  sha256sum "$(basename "$THEME_APK")" "$(basename "$APP_APK")" > SHA256SUMS
)

echo "Built APK packages:"
cat "$OUT_DIR/SHA256SUMS"
