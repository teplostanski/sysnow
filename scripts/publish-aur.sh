#!/usr/bin/env bash
set -euo pipefail

if [[ ${GITHUB_ACTIONS:-} != true || ${GITHUB_REPOSITORY:-} != teplostanski/sysnow ]]; then
  echo 'AUR publication is restricted to sysnow release jobs in GitHub Actions.' >&2
  exit 1
fi
: "${AUR_SSH_PRIVATE_KEY:?Set the AUR_SSH_PRIVATE_KEY repository secret}"
: "${RELEASE_TAG:?Release tag is required}"
if [[ ! $RELEASE_TAG =~ ^v?[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo 'AUR publication requires a stable release tag.' >&2
  exit 1
fi
case ${GITHUB_EVENT_NAME:-} in
  release) ;;
  push)
    if [[ ${GITHUB_REF_TYPE:-} != tag || ${GITHUB_REF_NAME:-} != "$RELEASE_TAG" ]]; then
      echo 'AUR publication requires the matching release tag push.' >&2
      exit 1
    fi
    ;;
  *) echo 'AUR publication requires a release or tag push.' >&2; exit 1 ;;
esac

project_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
metadata_dir=$(cd "${1:?Pass the directory containing PKGBUILD and .SRCINFO}" && pwd)
version=${RELEASE_TAG#v}
metadata_version=$(awk '$1 == "pkgver" && $2 == "=" {print $3}' "$metadata_dir/.SRCINFO")
[[ $metadata_version == "$version" ]] || { echo 'Release tag and AUR metadata version differ.' >&2; exit 1; }
grep -qx 'pkgbase = sysnow-bin' "$metadata_dir/.SRCINFO"
grep -qx 'pkgname = sysnow-bin' "$metadata_dir/.SRCINFO"

work_dir=$(mktemp -d "${RUNNER_TEMP:-/tmp}/sysnow-aur.XXXXXXXX")
cleanup() {
  rm -f "$work_dir/key" "$work_dir/ssh_config"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
umask 077
printf '%s\n' "$AUR_SSH_PRIVATE_KEY" > "$work_dir/key"
unset AUR_SSH_PRIVATE_KEY
ssh-keygen -y -P '' -f "$work_dir/key" > /dev/null
cat > "$work_dir/ssh_config" <<CONFIG
Host aur.archlinux.org
    User aur
    IdentityFile "$work_dir/key"
    IdentitiesOnly yes
    BatchMode yes
    StrictHostKeyChecking yes
    UserKnownHostsFile "$project_root/packaging/aur/known_hosts"
    ConnectTimeout 15
CONFIG
printf -v GIT_SSH_COMMAND 'ssh -F %q' "$work_dir/ssh_config"
export GIT_SSH_COMMAND
export GIT_TERMINAL_PROMPT=0

git clone ssh://aur@aur.archlinux.org/sysnow-bin.git "$work_dir/repository"
cd "$work_dir/repository"
if git rev-parse --verify HEAD > /dev/null 2>&1; then
  git checkout master
  current_version=$(awk '$1 == "pkgver" && $2 == "=" {print $3}' .SRCINFO)
  if [[ -z $current_version ]]; then
    echo 'Existing AUR version could not be determined.' >&2
    exit 1
  fi
  newest=$(printf '%s\n%s\n' "$current_version" "$version" | sort -V | tail -n 1)
  if [[ $newest != "$version" ]]; then
    echo "Refusing to replace AUR version $current_version with older version $version." >&2
    exit 1
  fi
else
  git symbolic-ref HEAD refs/heads/master
  current_version=''
fi

cp "$metadata_dir/PKGBUILD" PKGBUILD
cp "$metadata_dir/.SRCINFO" .SRCINFO
git add -- PKGBUILD .SRCINFO
if git diff --cached --quiet; then
  echo "sysnow-bin $version is already published; no changes."
  exit 0
fi
if [[ $current_version == "$version" ]]; then
  echo 'This version already exists with different metadata. Publish a new version.' >&2
  exit 1
fi
printf 'chore: release sysnow-bin %s\n' "$version" | \
  git -c user.name='github-actions[bot]' \
      -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
      commit --file=-
git push origin HEAD:master
