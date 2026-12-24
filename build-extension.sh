#!/bin/sh
# 웹과 확장앱은 public/ 의 같은 화면 코드를 씁니다. 여기서 확장앱 폴더를 만듭니다.
set -e
cd "$(dirname "$0")"
rm -rf dist/reference-drawer && mkdir -p dist/reference-drawer
cp -r public/. extension/. dist/reference-drawer/
rm -f dist/reference-drawer/app.webmanifest
sed -i.bak '/app.webmanifest/d' dist/reference-drawer/index.html && rm dist/reference-drawer/index.html.bak
