#!/usr/bin/env bash
# Build app iOS Câu Cá Pixel trên máy Mac và tải lên TestFlight.
# Dùng chung cho Codemagic (codemagic.yaml) và GitHub Actions.
# Cần biến môi trường: APPLE_TEAM_ID, ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8 (nội dung file .p8).
# Tùy chọn: APP_VERSION (mặc định 1.0), APP_BUILD (số build, mặc định theo giờ).
set -euo pipefail
cd "$(dirname "$0")"
for v in APPLE_TEAM_ID ASC_KEY_ID ASC_ISSUER_ID ASC_KEY_P8; do
  if [ -z "${!v:-}" ]; then echo "Thiếu biến $v (xem README, mục TestFlight)"; exit 1; fi
done
VERSION="${APP_VERSION:-1.0}"
BUILD="${APP_BUILD:-$(date -u +%y%m%d%H%M)}"
TMP="${TMPDIR:-/tmp}/caucapixel-build"
rm -rf "$TMP" && mkdir -p "$TMP"
KEY="$TMP/AuthKey_$ASC_KEY_ID.p8"
printf '%s\n' "$ASC_KEY_P8" > "$KEY"
trap 'rm -f "$KEY"' EXIT
AUTH=(-allowProvisioningUpdates -authenticationKeyPath "$KEY" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")

npm ci
node copy-web.js
npx cap sync ios

# Archive không ký: ký tự động lúc archive đòi chứng chỉ Development và một iPhone đã đăng ký.
# Bước export bên dưới tự tạo chứng chỉ phân phối và ký lại để tải lên App Store Connect.
echo "== Build phiên bản $VERSION, số build $BUILD"
xcodebuild -project ios/App/App.xcodeproj -scheme App \
  -configuration Release -destination 'generic/platform=iOS' \
  -archivePath "$TMP/App.xcarchive" \
  DEVELOPMENT_TEAM="$APPLE_TEAM_ID" CODE_SIGN_STYLE=Automatic \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" \
  MARKETING_VERSION="$VERSION" CURRENT_PROJECT_VERSION="$BUILD" \
  archive

cat > "$TMP/ExportOptions.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>teamID</key><string>$APPLE_TEAM_ID</string>
  <key>signingStyle</key><string>automatic</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
</dict></plist>
PLIST
xcodebuild -exportArchive -archivePath "$TMP/App.xcarchive" \
  -exportOptionsPlist "$TMP/ExportOptions.plist" -exportPath "$TMP/export" "${AUTH[@]}"
echo "== Đã tải bản $VERSION ($BUILD) lên App Store Connect. Chờ Apple xử lý 5-30 phút rồi xem ở tab TestFlight."
