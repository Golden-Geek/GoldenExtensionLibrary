# Golden Extension Library

[Browse the library](https://golden-geek.github.io/GoldenExtensionLibrary/) ·
[Propose an extension](https://github.com/Golden-Geek/GoldenExtensionLibrary/issues/new?template=extension.yml) ·
[Review submissions](https://github.com/Golden-Geek/GoldenExtensionLibrary/issues?q=is%3Aissue+is%3Aopen+label%3A%22extension+proposal%22)

Authors keep their packages and release archives in their own public GitHub repositories. The shared registry lists the approved releases and the compatible app IDs supplied by their authors. Cards use Golden package presentation metadata and images from the inspected archives.

Publish a GitHub Release with a SemVer tag such as `v1.2.0` and attach the prebuilt `.golden-extension`. Start from the [MapGyver Extension SDK](https://github.com/Golden-Geek/MapGyverExtensionSDK) for MapGyver packages. GitHub generates source snapshots for tags. The app installs prebuilt Golden archives attached to releases.

## Review a proposal

1. Review the submitted repository and release. Confirm the publisher controls its repository and package ID and can distribute the release. Check the target apps, capabilities, dependencies, platforms, and permissions with the relevant Golden host SDKs.
2. Record the publisher’s compatible app IDs, canonical owner and repository, exact archive filename, version, and independently verified SHA-256 in `catalog/releases.json`. IDs used by the desktop are the host SDK's `id`; register new apps in `catalog/apps.json`.
3. Increase `sequence` and update the UTC publication and expiry timestamps. Validity is at most 180 days. Retain the identity and digest of previous entries and mark releases `withdrawn` if they should be removed from discovery.
4. On the catalog signing account, set `GOLDEN_EXTENSION_ARCHIVE` to the verified Golden Core `golden_extension_archive` executable. With Node 26.5.0 run `node tools/catalog.mjs sign`, `node tools/catalog.mjs verify`, `node --test`, and `node tools/build.mjs`.
5. Open a PR containing the registry and the entire signed envelope. Include `Closes #<proposal>` in the PR description. Merging an approved PR records the decision, closes the issue, and deploys the library. Close declined issues with a reason.

GitHub Issues is the review queue. Maintainers can choose **Watch → Custom → Issues** and enable email for **Watching** in their [GitHub notification settings](https://github.com/settings/notifications). GitHub sends the email to the maintainer’s configured notification address.

## Desktop integration

Each participating host configures the shared [signed catalog endpoint](https://golden-geek.github.io/GoldenExtensionLibrary/catalog/v1.json), the pinned public keys, and an embedded seed. A catalog entry needs both the app declaration and the host capabilities to be shown. Installation runs through the desktop's ordinary package and permission review.

Apps can register a custom URI scheme in `catalog/apps.json` after the corresponding installer supports it. The web action follows `<scheme>://extensions/install?package=<encoded catalog package ID>&version=<encoded version>`. The app looks up the exact GitHub release and asset in its verified catalog and opens the installation review.

## Key custody

The initial catalog retains the MapGyver catalog trust root. The Windows signing account stores its dedicated key under `%LOCALAPPDATA%\Golden-Geek\MapGyverSigning\catalog-v1.dpapi` using current-user DPAPI. A managed signer can use `sign --stdin` and supply DER PKCS#8 through standard input. Keep private material out of Git, logs, arguments, and build jobs. Ship new trusted public keys to the participating hosts before rotating the publishing key.
