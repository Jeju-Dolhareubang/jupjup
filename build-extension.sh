#!/bin/sh
# 웹과 확장앱은 docs/ 의 같은 화면 코드를 씁니다. 여기서 확장앱 폴더를 만듭니다.
set -e
cd "$(dirname "$0")"
rm -rf dist/reference-drawer && mkdir -p dist/reference-drawer
cp -r docs/. extension/. dist/reference-drawer/
rm -f dist/reference-drawer/app.webmanifest
rm -f dist/reference-drawer/.nojekyll dist/reference-drawer/jupjup-whale.zip
# 확장앱은 여러 사이트에서 직접 썸네일을 읽으므로 웹용 접속 제한을 뺍니다
sed -i.bak -e '/app.webmanifest/d' -e '/Content-Security-Policy/d' dist/reference-drawer/index.html && rm dist/reference-drawer/index.html.bak
# 사이트에서 내려받는 파일
rm -f docs/jupjup-whale.zip && (cd dist && zip -qrX ../docs/jupjup-whale.zip reference-drawer)
