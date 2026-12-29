# Code signing policy

This policy covers ITRSnap releases published at [GitHub Releases](https://github.com/adarshsharma-ops/ITRSnap/releases). See the [Privacy policy](PRIVACY.md) for how the app handles tax documents, provider sessions and exports.

## What is signed today?

The Windows installer and launcher in v0.5.1 are unsigned. Both Mac packages are unsigned. The enclosed Mac apps have ad hoc signatures and have not been notarized. The standalone HTML file does not carry a Windows or Apple signature. Check each release's own notes for its signing status.

We are seeking free Windows code signing through SignPath Foundation. We have no approval or issued signature to announce. The attribution below applies **only to future releases that actually carry this signature**.

> Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

A signature identifies the publisher and helps detect changes to the signed file. It does not certify tax calculations, portal compatibility or eligibility for a tax scheme. No government affiliation is implied.

## Who can approve a release?

ITRSnap has a single maintainer. The same person currently holds all three roles.

| Role | Member | Responsibility |
| --- | --- | --- |
| Author and committer | [@adarshsharma-ops](https://github.com/adarshsharma-ops) | Maintain source, dependency locks and build scripts. |
| Reviewer | [@adarshsharma-ops](https://github.com/adarshsharma-ops) | Review every outside contribution before merge, including changes to workflows and installer inputs. |
| Signing approver | [@adarshsharma-ops](https://github.com/adarshsharma-ops) | Inspect each candidate and manually approve or reject each signing request. |

All team members must use multi-factor authentication on GitHub and SignPath. Confirm this before granting access or requesting signatures. Remove access when a role ends and update this list when responsibilities change. Never share passwords, one-time codes or signing secrets. Contributors outside the team have no signing authority.

## How a Windows release qualifies for signing

1. Review the exact commit in the [public repository](https://github.com/adarshsharma-ops/ITRSnap), including dependency updates, workflow changes and the files to be packaged. Use synthetic test data. Resolve any privacy or security concerns before release.
2. Require successful [CI tests](https://github.com/adarshsharma-ops/ITRSnap/actions/workflows/ci.yml) and a successful Windows job in the [desktop workflow](https://github.com/adarshsharma-ops/ITRSnap/actions/workflows/desktop.yml) for that commit. This workflow builds from source on a GitHub-hosted runner, verifies the runtime archive and tests installation, offline launch and removal. It produces unsigned candidates.
3. Once approved for the program, submit only the project’s own Windows installer from the matching GitHub Actions run through SignPath’s verified build integration. Restrict the artifact to `ITRSnap-Windows-x64-Setup.exe`, product name `ITRSnap` and the approved build’s product version. Reject mismatches and unexpected files. A signature on Setup covers the installer as distributed. It does not give a separate signature to the installed launcher. Do not sign Node.js or any other upstream binary using the project’s account.
4. The approver must check the commit, workflow run, artifact identity, version and test results before manually approving each request. No automatic approval or signing of arbitrary local uploads is permitted.
5. Before publishing, validate the returned Authenticode signature, trusted certificate chain, timestamp and expected publisher, **SignPath Foundation**. Test the signed installer on clean Windows. Generate SHA-256 checksums from the final downloads and verify the uploaded assets. Identify the exact signed files and link both policies in the release notes. Never describe an unsigned candidate as signed.

## Checking a download

Download the installer and `SHA256SUMS.txt` from the same release. In PowerShell, run these commands from the download folder.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath .\ITRSnap-Windows-x64-Setup.exe
Get-AuthenticodeSignature -LiteralPath .\ITRSnap-Windows-x64-Setup.exe |
    Select-Object Status, SignerCertificate, TimeStamperCertificate
```

Compare the hash to the matching entry. A checksum alone cannot establish the publisher. For a release marked signed, require a valid signature and the publisher named in the release notes. For v0.5.1 expect `NotSigned`. Keep operating system protections enabled. The [offline browser download](https://github.com/adarshsharma-ops/ITRSnap/releases/latest/download/ITRSnap.html) is available if installation is blocked.

## Reporting a problem

If a signature, file or checksum looks wrong, stop and [report it privately](SECURITY.md). Include the release tag, filename and observed hash, with no tax records or credentials. The maintainer will suspend affected signing or distribution, investigate the source and build history, coordinate with SignPath on any misuse or revocation, and document corrections on GitHub. The [SignPath Foundation Code of Conduct](https://signpath.org/terms) describes its reporting and revocation process.
