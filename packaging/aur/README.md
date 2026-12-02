# AUR packaging

`sysnow-bin` packages the Linux glibc release binaries for x86_64 and aarch64.
The executable is installed as `/usr/bin/sysnow`; Bun is not a runtime dependency.

The package uses the MIT license declared in `package.json` and the repository's
`LICENSE` file. The generator rejects missing license data,
unsupported release tags, version mismatches, and binaries with the wrong ELF architecture.
Stable release tags must be `X.Y.Z` or `vX.Y.Z` and match `package.json`.

After the npm workflow creates a stable GitHub Release and calls the Linux
workflow, or a release is published manually, the `aur` job waits for all release
binaries to be uploaded, generates `PKGBUILD` and `.SRCINFO`, and builds the
x86_64 package in an Arch Linux container. The `sysnow-bin-aur` Actions artifact
contains those metadata files and the tested `.pkg.tar.zst` package.
Archive checksums are generated from the exact `.tar.gz` files uploaded to the release.
The license is fetched from the release tag and its checksum is generated from
that tag's checked-out `LICENSE` file. Do not move release tags or replace assets
with different binaries after publishing AUR metadata.

AUR stores packaging metadata, not compiled packages. Only `PKGBUILD` and
`.SRCINFO` belong in the AUR Git repository. The `.pkg.tar.zst` file is provided
for local installation and verification.

To regenerate a recipe locally, first download and extract the two glibc Actions
artifacts into directories named `sysnow-linux-x64-glibc` and
`sysnow-linux-arm64-glibc` inside `artifacts/`. Each directory must contain its
`sysnow-linux-<arch>-glibc.tar.gz` archive. Leave the archives compressed.
Then, from the project root:

```sh
node scripts/prepare-aur.js v0.0.1 artifacts dist/aur
cd dist/aur
makepkg --printsrcinfo > .SRCINFO
makepkg
```

`makepkg` downloads the release archive for the current architecture and the
license, verifies their checksums, extracts `sysnow`, and packages it without stripping the
embedded Bun executable. It must run as a regular user on Arch Linux.

AUR publication requires an AUR account with an SSH public key registered in
its settings. Keep the corresponding private key out of this repository.

## Automatic publication

Add the dedicated, unencrypted private key as the GitHub Actions repository
secret `AUR_SSH_PRIVATE_KEY`. Its public key must be registered with your AUR
account. No passphrase secret is needed.

The separate `aur-publish` job runs after package validation for stable GitHub
Releases. It clones `ssh://aur@aur.archlinux.org/sysnow-bin.git`, updates only
`PKGBUILD` and `.SRCINFO`, commits as `github-actions[bot]`, and pushes to `master`.
The first push also creates the AUR package if the name is available and the
account has permission to publish it. Later updates require maintainer access.

An identical rerun creates no commit. An older version or changed metadata for
an already published version is rejected. Publication jobs are serialized.
If publication alone fails, use **Re-run failed jobs** to retry it without
rebuilding or uploading the release binaries again.

The AUR SSH host key is pinned in `known_hosts`; a changed host key causes
publication to fail. The ED25519 fingerprint is
`SHA256:RFzBCUItH9LZS0cKB5UE6ceAYhBD5C8GeOBip8Z11+4`.
It was checked against the host key reported in the
[Arch Linux mailing list](https://lists.archlinux.org/archives/list/aur-general%40lists.archlinux.org/thread/QGMGBWYKYV65N3XWACC4J66CMNKMIDSR/).
Review any future key rotation before updating the pinned key.
