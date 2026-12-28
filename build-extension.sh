#!/bin/sh
# 웹과 확장앱은 docs/ 의 같은 화면 코드를 씁니다. 여기서 확장앱 폴더를 만듭니다.
set -e
cd "$(dirname "$0")"
# 확장앱 버전은 두 파일이 같아야 합니다. 올리면 이미 설치한 사람에게 새 버전 알림이 갑니다.
V=$(sed -n 's/.*"version": "\([0-9.]*\)".*/\1/p' extension/manifest.json)
grep -q "\"version\": \"$V\"" docs/version.json || { echo "버전이 다릅니다: extension/manifest.json, docs/version.json" >&2; exit 1; }
rm -rf dist/reference-drawer && mkdir -p dist/reference-drawer
cp -r docs/. extension/. dist/reference-drawer/
rm -f dist/reference-drawer/app.webmanifest
rm -f dist/reference-drawer/.nojekyll dist/reference-drawer/jupjup-whale.zip
# 확장앱은 여러 사이트에서 직접 썸네일을 읽으므로 웹용 접속 제한을 뺍니다
sed -i.bak -e '/app.webmanifest/d' -e '/Content-Security-Policy/d' dist/reference-drawer/index.html && rm dist/reference-drawer/index.html.bak
# 사이트에서 내려받는 파일
rm -f docs/jupjup-whale.zip && (cd dist && zip -qrX ../docs/jupjup-whale.zip reference-drawer)

# 회사용: 로그인 서버에 연결하지 않고 그 컴퓨터에만 저장합니다. 사이트에는 올리지 않습니다.
rm -rf dist/jupjup-office dist/jupjup-office.zip && cp -r dist/reference-drawer dist/jupjup-office
echo '{}' > dist/jupjup-office/config.json
rm -rf dist/jupjup-office/version.json dist/jupjup-office/privacy.html
sed -i.bak 's/"name": "줍줍"/"name": "줍줍 (회사용)"/' dist/jupjup-office/manifest.json && rm dist/jupjup-office/manifest.json.bak
grep -q '회사용' dist/jupjup-office/manifest.json
(cd dist && zip -qrX jupjup-office.zip jupjup-office)
