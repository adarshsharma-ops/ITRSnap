# Contributing to ITRSnap

Start with the [build and test steps](README.md#build-from-source). Keep all work in a development checkout that never contains personal documents. Use the app’s example or create fictional values in a test.

## A useful bug report

Describe the release, OS and browser, the tax or calendar year and the actions you took. State the expected and observed result and give a minimal invented example. A fictional dividend of ₹100 appearing twice is enough to demonstrate a duplicate. Do not upload files or screenshots from real users. For vulnerabilities, see [SECURITY.md](SECURITY.md).

## Protecting releases

The [Code signing policy](CODE_SIGNING.md) lists who can merge changes and approve releases. The maintainer reviews outside contributions before merging. Team members must use multi-factor authentication on GitHub and SignPath. Never include signing credentials or personal application details in a pull request.

Changes to data handling must include a review of the [Privacy policy](PRIVACY.md). Test any change to installer inputs or executable metadata on the Windows runner. Release notes must link both policies and identify which downloads, if any, have verified signatures.

## Before opening a pull request

1. Keep a change focused. Include regression tests with synthetic inputs. For tax logic, cite the relevant official source, year, assumptions and unsupported cases.
2. Preserve the offline browser path. Avoid telemetry and remote assets. Test provider adapters with mocked pages only. Keep sign-in, approvals and submission under user control.
3. Run `npm run build`, `npm test` and `npm run test:ui`. Stage individual source paths and inspect `git diff --cached`. Run `npm run check:public` to check indexed files and the built HTML. This is a limited automated check. Review your commit metadata and diff manually as well.
4. Do not stage generated HTML, archives, native apps, logs, screenshots, personal information or dependencies. The maintainer builds the browser download from a clean checkout.

The source allowlist is in `.gitignore` and `tools/check-public.cjs`. If adding a file type, review both. Existing tax identifiers in tests are deliberate fictional fixtures. Contribute only material you can share under the [MIT license](LICENSE). Preserve third-party notices.
