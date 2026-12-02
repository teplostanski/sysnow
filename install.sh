#!/bin/sh
set -eu

fail() {
  printf 'sysnow: %s\n' "$*" >&2
  exit 1
}

[ "$(uname -s)" = Linux ] || fail 'Only Linux is supported.'
case "$(uname -m)" in
  x86_64) arch=x64 ;;
  aarch64|arm64) arch=arm64 ;;
  *) fail 'Supported architectures: x86_64 and aarch64.' ;;
esac

for tool in curl sha256sum mktemp; do
  command -v "$tool" >/dev/null 2>&1 || fail "Required command not found: $tool"
done

libc=glibc
if command -v getconf >/dev/null 2>&1 && getconf GNU_LIBC_VERSION >/dev/null 2>&1; then
  libc=glibc
elif ldd --version 2>&1 | grep -qi musl; then
  libc=musl
else
  fail 'Could not detect glibc or musl.'
fi

: "${HOME:?HOME must be set}"
bin_dir="$HOME/.local/bin"
asset="sysnow-linux-$arch-$libc"
mkdir -p "$bin_dir"
work_dir=$(mktemp -d "$bin_dir/.sysnow-install.XXXXXXXX")
cleanup() {
  rm -f "$work_dir/$asset" "$work_dir/$asset.sha256"
  rmdir "$work_dir"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

base_url='https://github.com/teplostanski/sysnow/releases'
printf 'Downloading %s...\n' "$asset"
# Resolve latest once so both downloads refer to the same release.
latest_url=$(curl --fail --silent --show-error --location \
  --proto '=https' --proto-redir '=https' --connect-timeout 15 --max-time 120 \
  --output /dev/null --write-out '%{url_effective}' "$base_url/latest")
case "$latest_url" in
  "$base_url/tag/"?*) tag=${latest_url#"$base_url/tag/"} ;;
  *) fail 'Could not resolve the latest release.' ;;
esac
release_url="$base_url/download/$tag"
curl --fail --silent --show-error --location \
  --proto '=https' --proto-redir '=https' --connect-timeout 15 --max-time 120 \
  --output "$work_dir/$asset.sha256" "$release_url/$asset.sha256"
curl --fail --silent --show-error --location \
  --proto '=https' --proto-redir '=https' --connect-timeout 15 --max-time 300 \
  --output "$work_dir/$asset" "$release_url/$asset"

# Accept exactly one checksum for the expected asset, never arbitrary paths.
checksum=$(cat "$work_dir/$asset.sha256")
printf '%s\n' "$checksum" | LC_ALL=C grep -Eq "^[0-9a-f]{64}  $asset$" \
  || fail 'Invalid checksum file.'
[ "$(printf '%s\n' "$checksum" | wc -l)" -eq 1 ] || fail 'Invalid checksum file.'
(cd "$work_dir" && sha256sum -c "$asset.sha256")
chmod 755 "$work_dir/$asset"
mv -f "$work_dir/$asset" "$bin_dir/sysnow"
printf 'Installed sysnow to %s/sysnow\n' "$bin_dir"
case ":${PATH:-}:" in
  *":$bin_dir:"*) printf 'Run: sysnow\n' ;;
  *) printf 'Add this line to your shell configuration (for zsh: ~/.zshrc):\n  export PATH="$HOME/.local/bin:$PATH"\n' ;;
esac
