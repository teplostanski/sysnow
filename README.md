# sysnow

[![npm](https://img.shields.io/npm/v/sysnow?logo=npm&label=npm)](https://www.npmjs.com/package/sysnow)
[![AUR](https://img.shields.io/aur/version/sysnow-bin?logo=archlinux&label=AUR)](https://aur.archlinux.org/packages/sysnow-bin)
[![GitHub Release](https://img.shields.io/github/v/release/teplostanski/sysnow?logo=github&label=release)](https://github.com/teplostanski/sysnow/releases/latest)

A lightweight Linux CLI that brings distro details, CPU, memory, swap, and disk usage into one clear view.

![sysnow: Linux, CPU, disk, RAM, and swap information](assets/screenshot.png)

## Installation

### npm

Requires Linux and Bun available in PATH. Once the package is published:

```sh
npm install -g sysnow
sysnow
```

The npm package runs the TypeScript CLI using Bun. The standalone binaries
below include their own runtime.

### Standalone binary

Install the latest version for the current user in `~/.local/bin`:

```sh
curl -fsSL https://raw.githubusercontent.com/teplostanski/sysnow/main/install.sh | sh
```

The script detects the architecture and libc, downloads a gzip-compressed archive
from the latest stable GitHub Release, verifies its SHA-256 checksum, and extracts
the executable before replacing the installed file.
Requires `curl`, `sha256sum`, `tar`, and `gzip`. Installation does not require sudo or Bun.
The musl build requires `libstdc++` and `libgcc`.
The command will work once the first stable release is published and CI finishes
uploading its files. The script URL assumes the `main` branch.

If `~/.local/bin` is not in PATH yet, add this line to `~/.zshrc`:

```sh
export PATH="$HOME/.local/bin:$PATH"
```

Run the installation command again to update. To uninstall:

```sh
rm "$HOME/.local/bin/sysnow"
```

## Running from source

Install development dependencies once to enable the Husky hooks:

```sh
pnpm install --frozen-lockfile
```

```sh
bun run start
```

Displays the distribution, version or build ID, kernel, architecture, hostname,
uptime, CPU model, and logical CPU count.
Shows total, used, and available capacity for the `/` filesystem, RAM, and swap.
Separate disks and other mount points are not displayed yet.

Used RAM is calculated as `MemTotal - MemAvailable`: available memory includes
cache that the system can reclaim.
Available disk space is reported for a regular user; filesystem reservations
can cause used and available space to add up to less than the total.

Colors are enabled in a terminal and disabled when output is redirected.

```sh
NO_COLOR=1 bun run start
bun run src/cli.ts --help
```

## Linux builds

GitHub Actions builds executables on pushes, pull requests, and manual runs
of the `Build Linux binaries` workflow:

| Architecture | glibc | musl (Alpine) |
| --- | --- | --- |
| x64 | `sysnow-linux-x64-glibc` | `sysnow-linux-x64-musl` |
| ARM64 | `sysnow-linux-arm64-glibc` | `sysnow-linux-arm64-musl` |

Each Actions artifact contains `sysnow-linux-<arch>-<libc>.tar.gz` and its
`.tar.gz.sha256` checksum. The archive contains the `sysnow` executable and
preserves execute permission. Bun is not required to run it.
Downloading an artifact through the GitHub interface produces an outer ZIP file.
Builds are tested on their native architecture: glibc on Ubuntu and musl in an
Alpine container. The musl build requires `libstdc++` and `libgcc`.

When a GitHub Release is published, CI also builds all four variants and uploads
`sysnow-linux-<arch>-<libc>.tar.gz` archives with `.tar.gz.sha256` files to that release.
The installation script uses these files.

For Linux x64 with glibc, after downloading and extracting the Actions artifact:

```sh
sha256sum -c sysnow-linux-x64-glibc.tar.gz.sha256
tar -xzf sysnow-linux-x64-glibc.tar.gz
./sysnow
```

To update the screenshot with real data from the current system:

```sh
bun run screenshot
```

Requires Bun, Chromium or Google Chrome, and Noto Sans Mono or DejaVu Sans Mono.
The image is saved to `assets/screenshot.png`.

## AUR packaging

The packaging workflow prepares `sysnow-bin` for x86_64 and aarch64 from the
glibc release binaries. It generates `PKGBUILD` and `.SRCINFO`, validates an
x86_64 Arch package, and uploads the result as the `sysnow-bin-aur` Actions artifact.
After validation, a separate job automatically commits and pushes `PKGBUILD`
and `.SRCINFO` to AUR using the `AUR_SSH_PRIVATE_KEY` repository secret.
See [AUR packaging](packaging/aur/README.md) for details.

## npm releases

The Husky `pre-push` hook checks every pushed `v*` tag against the `package.json`
version in its referenced commit, including annotated tags. A mismatch blocks
the push locally. Branch pushes, other tags, and tag deletions are not checked.

The `npm-release.yml` workflow uses
[teplostanski/actions](https://github.com/teplostanski/actions) to publish on
`v*` tag pushes. The tag must match the version in `package.json`.
Stable versions use `latest`; named prereleases use their channel, such as `beta`.
The workflow runs the CLI and checks the package contents before publishing.

Publish the initial version manually before setting up trusted publishing:

```sh
pnpm install --frozen-lockfile
bun run start
npm publish --access public
```

Then configure a GitHub Actions trusted publisher in the npm package settings:

| Field | Value |
| --- | --- |
| Organization or user | `teplostanski` |
| Repository | `sysnow` |
| Workflow filename | `npm-release.yml` |
| Environment name | Leave empty |
| Allowed actions | Allow `npm publish` |

The workflow uses OIDC and does not require `NPM_TOKEN`.
Linux release binaries and AUR packaging remain in the separate
`Build Linux binaries` workflow, triggered by publishing a GitHub Release.

## License

[MIT](LICENSE) 2026-present [Teplostanski Igor](https://github.com/teplostanski)
