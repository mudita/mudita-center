# mcd

Command-line tool for the Mudita Center release bucket: it publishes device firmware packages, lists and downloads them, and releases production versions. Mudita Center and the release server (`v2-get-release` in mudita-center-server) read what mcd writes.

```sh
npm run mcd -- release --help
npm run mcd -- release <command> --help
```

Developer and QA scenarios (step-by-step, with commands) are on Confluence: "How to Publish Firmware with mcd".

## Rules

These apply to people and to AI agents alike.

- **The bucket is written only by mcd.** Never copy files to `v3/` by hand or with `aws s3`: mcd keeps `channels.json`, the indexes, `latest/` and the locks consistent, and refuses a product with releases but no index.
- **Never publish to `production` or `test-production` to try something.** Use your own `qa-<name>` or `dev-<name>` channel.
- **Start every changing command with `--dry-run`** and check the plan before running it for real.
- **The `X.Y.Z` part of the published version must be the version the device reports after the update**: Mudita Center compares only that part (a `-dev.N` or `-rc.N` suffix is ignored). mcd reads it from the package (Device N: image header; Harmony, Pure: `version.json`).
- **Released packages go to a `qa-*` channel, builds from branches to `dev-*`.** In `qa-*` the version stays exactly as released (e.g. `2.10.0`); in `dev-*` and `daily` mcd publishes `X.Y.Z-dev.N`, and the channels are pruned.
- **Packages signed or encrypted with a test key never go to `production`.**
- `--yes` skips confirmations; use it only in CI or when the plan was already checked.

## Setup

1. Install Node.js, the repository dependencies (`npm ci`) and the AWS CLI v2. Access to the release bucket role is requested from IT support; the SSO start URL, the account and the role name are kept in the team's internal notes, not in this repository.
2. Once per computer, create the SSO profile:

   ```sh
   aws configure sso --profile mudita-releases
   #   SSO start URL:  <from the team's internal notes>
   #   SSO region:     eu-central-1
   #   role:           <the release bucket role>
   #   default region: eu-central-1
   ```

3. Run mcd from the repository root. It uses the `mudita-releases` profile when it is configured (`AWS_PROFILE` or `--profile` choose another one; in CI, with `CI` or `GITHUB_ACTIONS` set, credentials come from the environment). When the SSO session is missing or expired (after a few hours), mcd offers to run `aws sso login` and then continues.

Every command needs credentials except `download`, which falls back to public files without them.

## Products

| Device         | Product         | Package                                                        | Version read from                                       | Platform |
| -------------- | --------------- | -------------------------------------------------------------- | ------------------------------------------------------- | -------- |
| Mudita Harmony | `BellHybrid`    | `BellHybrid-X.Y.Z-RT1051-Update.tar` (not the `.tar.xz` image) | `version.json` in the archive (also commit, bootloader) | `rt1051` |
| Mudita Pure    | `PurePhone`     | `PurePhone-X.Y.Z-RT1051-Update.tar`                            | `version.json` in the archive (also commit, bootloader) | `rt1051` |
| Device N       | `MuditaDeviceN` | `.img`                                                         | the image header (also build, minimum bootloader)       | `nucleo` |

mcd knows the platform of these products and reads the version from the package, so `publish` needs only `--product`, `--channel` and `--file`. A given `--version` must match the package. Products are defined in `src/lib/products/products.ts`; a product mcd does not know is published as given and needs `--platform` and `--version`. A new product needs no change in the release server.

## Channels

| Channel           | Purpose                                   | Versions                 | Delete                           |
| ----------------- | ----------------------------------------- | ------------------------ | -------------------------------- |
| `production`      | Official releases                         | `X.Y.Z`                  | never; use `rollback`            |
| `test-production` | Release candidates before release         | `X.Y.Z` or `X.Y.Z-rc.N`  | single versions (`delete`)       |
| `daily`           | Latest development build                  | `X.Y.Z-dev.N`            | keeps the newest 30              |
| `dev-<name>`      | Feature branches, own tests               | `X.Y.Z-dev[.<suffix>].N` | yes; files expire after 180 days |
| `qa-<name>`       | QA scenarios, released packages for tests | any SemVer without `+`   | yes                              |

- Channel names: lowercase letters, digits and single dashes, at most 48 characters. The channel is always given explicitly with `--channel`; its prefix decides how versions are set and whether it is pruned.
- **Exact version** in `production`, `test-production` and `qa-*`: published as given. **Numbered build** in `dev-*` and `daily`: mcd adds `-dev.N` (or `-dev.<suffix>.N` with `--suffix`) to `X.Y.Z`; `N` is the next free build number unless `--build` is given. No `+` anywhere: it breaks URLs and S3 keys.
- Versions in `production` and `test-production` are never replaced.
- `latest` moves only forward; publishing a lower version needs `--no-latest` or `--allow-latest-downgrade`.
- Production is released in two steps, approved by the Mudita Center team: `publish --channel production` (asks to type the product name, does not move `latest`), then `release`.

## Commands

All commands take `--product <Product>` and `--channel <channel>` where they apply, plus `--json` (machine-readable output on stdout; human output goes to stderr) and `--profile`. `publish` prints a plan and publishes; `--dry-run` only prints the plan. Publishing to `production`, `release`, `rollback` and the delete commands also ask for confirmation, which `--yes` skips.

### list

```sh
npm run mcd -- release list                                            # channels, products, latest, number of versions
npm run mcd -- release list --channel production                       # one channel
npm run mcd -- release list --product BellHybrid --channel production  # versions: size, date, mandatory versions
```

### download

```sh
npm run mcd -- release download --product BellHybrid --channel production --out ./packages
npm run mcd -- release download --product BellHybrid --channel production --version 1.9.0 --out ./packages
```

Downloads the `latest` version, or `--version`, under its name from the bucket and checks its sha256 against the manifest or, when logged in, the index (older Harmony and Pure manifests have no sha256). `--out` is the target folder (default: current); an existing file is overwritten only with `--force`.

### publish

```sh
# A Harmony package for tests (version from version.json)
npm run mcd -- release publish --product BellHybrid --channel qa-<name> --file ./BellHybrid-2.10.0-RT1051-Update.tar --verify stage

# With its flashing image, so the version can also be flashed in Developer tools › Flash image
npm run mcd -- release publish --product BellHybrid --channel qa-<name> --file ./BellHybrid-2.10.0-RT1051-Update.tar --image ./BellHybrid-2.10.0-RT1051-image.tar.xz

# A Device N development build (version from the header, published as X.Y.Z-dev.N)
npm run mcd -- release publish --product MuditaDeviceN --channel dev-feature-ota-fix --file build/image.img --verify stage

# Production: publish without offering it
npm run mcd -- release publish --product MuditaDeviceN --channel production --file build/image.img
```

| Option                      | Effect                                                                                              |
| --------------------------- | --------------------------------------------------------------------------------------------------- |
| `--file`                    | package file (required)                                                                             |
| `--channel`                 | target channel (required)                                                                           |
| `--version`                 | checked against the package; needed only for products mcd does not know                             |
| `--platform`                | `platform` in the manifest, only for products mcd does not know                                     |
| `--suffix`, `--build`       | dev versions: `X.Y.Z-dev.<suffix>.<build>`                                                          |
| `--mandatory A B`           | versions installed first (sequential update); they must be published in the same channel            |
| `--no-latest`               | publish only the version folder, e.g. an older version for a downgrade test                         |
| `--allow-latest-downgrade`  | move `latest` to a lower version                                                                    |
| `--force`                   | replace an existing version (not in `production` or `test-production`)                              |
| `--verify stage\|prod\|URL` | check the result on a release server afterwards                                                     |
| `--commit`, `--run-url`     | recorded in the manifest (CI fills `--commit` from `GITHUB_SHA`)                                    |
| `--image`                   | flashing image (`*-image.tar.xz`, Harmony and Pure) put next to the package and listed in the index |
| `--published-at`            | ISO time of the first publication, for an old version imported from another layout                  |

The plan shows the version, the target key, the sha256 and how `latest` changes.

### attach-images

```sh
npm run mcd -- release attach-images --product BellHybrid --channel production --dry-run
```

Lists flashing images (`*-image.tar.xz`) that already lie in the folders of published versions in the index, e.g. images uploaded by hand before mcd. Packages and `latest` are not changed; `channels.json` counts the versions with an image.

### link-latest

```sh
npm run mcd -- release link-latest --product BellHybrid --channel production --dry-run
```

Lists versions published before mcd whose update package and flashing image were left only in `latest/` (e.g. Harmony 2.0.0–2.5.0) in the index, without copying anything: their entries have `"folder": "latest"` and point to the files where they are. Such versions are shown in Developer tools (install and flash) but are never made `latest` (`release`, `rollback` and `delete` skip them, as they have no manifest of their own), and mcd never deletes the files they point to when it cleans `latest/`. They have no sha256, so `verify` does not check them.

### verify

```sh
npm run mcd -- release verify --product BellHybrid --channel qa-<name> --server stage
npm run mcd -- release verify --product BellHybrid --channel production --version 2.10.0 --server prod
```

Asks the release server for `latest` (or `--version`), downloads the file and compares it with the index: `v2-get-release ✓ sha256 ✓` means Mudita Center gets exactly the published package.

### release and rollback (production)

```sh
npm run mcd -- release release --product MuditaDeviceN --version 0.3.0 --verify prod
npm run mcd -- release rollback --product MuditaDeviceN --to 0.2.0 --verify prod   # default: the highest version below the released one
```

`release` moves production `latest` to a published version and makes it available to all users; `rollback` moves it back. Nothing is deleted. Both ask to type the product name.

### delete, delete-channel, prune

```sh
npm run mcd -- release delete --product MuditaDeviceN --channel dev-ota-fix --version 0.3.0-dev.2
npm run mcd -- release delete-channel --channel dev-feature-ota-fix   # --product limits it to one product
npm run mcd -- release prune --older-than 180                    # dev-* channels without publications for 180 days
npm run mcd -- release rewrite-indexes                            # after a change of PRIVATE_INDEXES
```

Versions are never deleted from `production`; whole channels can be deleted only for `dev-*` and `qa-*`. A version that another version lists as mandatory is deleted only with `--force-mandatory`. A deleted or replaced file can be restored for 90 days from the bucket versioning (ask DevOps).

## Bucket layout

```
v3/channels.json                                 all channels and products (private)
v3/<channel>/<Product>/index.json                versions of a product in a channel (private)
v3/<channel>/<Product>/<version>/manifest.json   one published version (public)
v3/<channel>/<Product>/<version>/<package>       its package (public)
v3/<channel>/<Product>/<version>/*-image.tar.xz  its flashing image, if published (public; Harmony, Pure)
v3/<channel>/<Product>/latest/                   copy of the version Mudita Center offers (public)
```

- Bucket `muditacenterosreleaseweb-muditaoslatestreleases07-fomskribsxjs`, region `eu-central-1`.
- Locks and indexes are private: developer-releases in mudita-center-server reads the indexes with its read-only key. `PRIVATE_INDEXES` in `src/lib/layout.ts` sets the access of the indexes; after a change, `release rewrite-indexes` writes the existing ones again. Manifests and packages are public: the release server reads `manifest.json` by path and Mudita Center downloads the package.
- `manifest.json` is the format read by `v2-get-release`: `releases[0]` with `version`, `target` (= product), `platform`, `files.tar` (package name), `mandatory_versions`, `checksums.sha256`, and `build` (header data, commit, branch (in CI, from `GITHUB_REF_NAME`), `published_by`: `cli` or `github-actions`, never a personal name).
- Writes to one channel and product are serialised by a `.lock` object (conditional writes, renewed every 2 minutes while the operation runs, released in place, taken over 10 minutes after the last renewal). Deleting a channel or pruning takes the same lock; `channels.json` is updated from the stored index under its own lock.
- The role deletes in `daily`, `dev-*`, `qa-*` and `test-production`, and in `production` only in `latest/` and locks; a bucket policy protects the rest of `production`. Without delete permission publishing still works (outdated files stay with a warning) and the delete commands end with exit code 4.
- The bucket is versioned: a deleted or replaced file can be restored for 90 days. Files under `v3/dev-` expire 180 days after their upload (lifecycle rule), so a publication to a `dev-*` channel drops older versions from its index; `prune` removes channels nobody publishes to.

## Exit codes and errors

`0` success, `1` failure, `2` usage error, `4` missing or expired credentials or permissions.

| Message                                                      | Cause and fix                                                                                                                             |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `AWS credentials missing, expired or without access`         | login refused or not possible (no interactive terminal): `aws sso login --profile mudita-releases`; if it persists, no access to the role |
| `No AWS profile configured`                                  | `aws configure sso --profile mudita-releases` (Setup)                                                                                     |
| `… has releases but no index.json`                           | something was written outside mcd; the Mudita Center team adds it to the index                                                            |
| `… not found in <channel>`                                   | wrong product, channel or version: check with `list`                                                                                      |
| `Unknown product …: pass --platform (and --version)`         | the product name is wrong (`BellHybrid`, `PurePhone`, `MuditaDeviceN`), or a new product needs both options                               |
| `Mandatory version … is not published in <channel>`          | publish the mandatory versions to the same channel first, or leave out `--mandatory`                                                      |
| `Version … does not match the version in the package`        | wrong `--version`, or the wrong file; leave out `--version`                                                                               |
| `Not a MuditaOS update package`                              | Harmony, Pure: use the `*-Update.tar` file, not the `.tar.xz` image                                                                       |
| `latest is …; publishing … would move it back`               | `--no-latest` or `--allow-latest-downgrade`                                                                                               |
| `The manifest has no sha256, so the package was not checked` | an older Harmony or Pure release downloaded without logging in; log in to check it against the index                                      |

## Development

```sh
npx jest -c apps/mcd/jest.config.ts
npx tsc -p apps/mcd/tsconfig.app.json --noEmit
```

Bucket access goes through `ReleaseStorage` (`src/lib/storage`): `S3Storage` for AWS, `PublicStorage` for public reads, `MemoryStorage` in tests. Channel and version rules are in `src/lib/channels.ts` and `src/lib/versions.ts`, publishing and indexes in `src/lib/release-repository.ts`.
