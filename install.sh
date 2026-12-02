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

for tool in curl sha256sum mktemp tar gzip; do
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
asset="sysnow-linux-$arch-$libc.tar.gz"
mkdir -p "$bin_dir"
work_dir=$(mktemp -d "$bin_dir/.sysnow-install.XXXXXXXX")
cleanup() {
  rm -f "$work_dir/$asset" "$work_dir/$asset.sha256" "$work_dir/sysnow"
  rmdir "$work_dir"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

base_url='https://github.com/teplostanski/sysnow/releases'
printf 'Resolving latest release...\n'
# Resolve latest once so both downloads refer to the same release.
latest_url=$(curl --fail --silent --show-error --location \
  --proto '=https' --proto-redir '=https' --connect-timeout 15 --max-time 120 \
  --output /dev/null --write-out '%{url_effective}' "$base_url/latest")
case "$latest_url" in
  "$base_url/tag/"?*) tag=${latest_url#"$base_url/tag/"} ;;
  *) fail 'Could not resolve the latest release.' ;;
esac
release_url="$base_url/download/$tag"
printf 'Fetching checksum for %s...\n' "$tag"
curl --fail --silent --show-error --location \
  --proto '=https' --proto-redir '=https' --connect-timeout 15 --max-time 120 \
  --output "$work_dir/$asset.sha256" "$release_url/$asset.sha256"
printf 'Downloading %s (%s)...\n' "$asset" "$tag"
curl --fail --progress-bar --show-error --location \
  --proto '=https' --proto-redir '=https' --connect-timeout 15 --max-time 300 \
  --output "$work_dir/$asset" "$release_url/$asset"

# Accept exactly one checksum for the expected asset, never arbitrary paths.
printf 'Verifying SHA-256...\n'
checksum=$(cat "$work_dir/$asset.sha256")
digest=${checksum%% *}
printf '%s\n' "$digest" | LC_ALL=C grep -Eq '^[0-9a-f]{64}$' || fail 'Invalid checksum file.'
[ "$checksum" = "$digest  $asset" ] || fail 'Invalid checksum file.'
(cd "$work_dir" && sha256sum -c "$asset.sha256")
printf 'Extracting sysnow...\n'
tar -xOzf "$work_dir/$asset" sysnow > "$work_dir/sysnow"
[ -s "$work_dir/sysnow" ] || fail 'Archive contains no executable.'
chmod 755 "$work_dir/sysnow"
mv -f "$work_dir/sysnow" "$bin_dir/sysnow"
printf 'Installed sysnow to %s/sysnow\n' "$bin_dir"
case ":${PATH:-}:" in
  *":$bin_dir:"*) printf 'Run: sysnow\n' ;;
  *) printf 'Add this line to your shell configuration (for zsh: ~/.zshrc):\n  export PATH="$HOME/.local/bin:$PATH"\n' ;;
esac
