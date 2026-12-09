#!/bin/sh
set -eu
cd "$(dirname "$0")"
version=1.12.36
checksum=505a513b5d7957ddec9d6a443b683ec0bf2cf550b9297f4efffb32bde770be48
temporary=$(mktemp -d)
trap 'rm -rf "$temporary"' EXIT
curl -fsSL --retry 3 "https://github.com/element-hq/element-web/releases/download/v$version/element-v$version.tar.gz" -o "$temporary/element.tar.gz"
echo "$checksum  $temporary/element.tar.gz" | sha256sum --check --status
mkdir -p "$temporary/element"
tar -xzf "$temporary/element.tar.gz" --strip-components=1 -C "$temporary/element"
# Replace the generated release directory only after verification and extraction.
rm -rf element
mv "$temporary/element" element
