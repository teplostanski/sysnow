# AUR packaging

`sysnow-bin` packages the Linux glibc release binaries for x86_64 and aarch64.
The executable is installed as `/usr/bin/sysnow`; Bun is not a runtime dependency.

The package uses the MIT license declared in `package.json` and the repository's
`LICENSE` file. The generator rejects missing license data,
unsupported release tags, version mismatches, and binaries with the wrong ELF architecture.
Stable release tags must be `X.Y.Z` or `vX.Y.Z` and match `package.json`.

After a stable GitHub Release is published, the `aur` job waits for all release
binaries to be uploaded, generates `PKGBUILD` and `.SRCINFO`, and builds the
x86_64 package in an Arch Linux container. The `sysnow-bin-aur` Actions artifact
contains those metadata files and the tested `.pkg.tar.zst` package.
The binary checksums are generated from the same artifacts uploaded to the release.
The license is fetched from the release tag and its checksum is generated from
that tag's checked-out `LICENSE` file. Do not move release tags or replace assets
with different binaries after publishing AUR metadata.

AUR stores packaging metadata, not compiled packages. Only `PKGBUILD` and
`.SRCINFO` belong in the AUR Git repository. The `.pkg.tar.zst` file is provided
for local installation and verification.

To regenerate a recipe locally, first download and extract the two glibc Actions
artifacts into directories named `sysnow-linux-x64-glibc` and
`sysnow-linux-arm64-glibc` inside `artifacts/`. Each directory must contain `sysnow`.
Then, from the project root:

```sh
node scripts/prepare-aur.js v0.0.1 artifacts dist/aur
cd dist/aur
makepkg --printsrcinfo > .SRCINFO
makepkg
```

`makepkg` downloads the release binary for the current architecture and the
license, verifies their checksums, and packages them without stripping the
embedded Bun executable. It must run as a regular user on Arch Linux.

AUR publication requires an AUR account with an SSH public key registered in
its settings. Keep the corresponding private key out of this repository.
