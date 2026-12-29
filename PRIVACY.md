# Privacy policy

This policy covers the ITRSnap offline browser app, desktop installers and optional desktop helper distributed by the [ITRSnap project](https://github.com/adarshsharma-ops/ITRSnap). You can review documents without an ITRSnap account or an internet connection.

**Your return is processed on your device.** ITRSnap has no service that receives your workspace, login credentials or uploaded statements. The app includes no advertising, analytics or remote crash reporting. It does not sell or share personal data for marketing. The project does not operate a backup or password recovery service.

## What the app reads

When you type figures or choose documents, the app can process names, tax identifiers, accounts, financial amounts, employer details, securities, foreign assets, transaction dates and other information present in those files. It uses this information to prepare your review, compare sources, identify duplicates and highlight missing information. You decide which findings to use. ITRSnap does not file returns or send replies to authorities.

The tab holds the working return and unlocked information in memory. The app does not keep a browser database of returns. If you choose folder pickup, use an empty private folder for just this taxpayer. On the Documents screen, the app checks for new supported files in that folder for up to ten minutes. It skips subfolders and leaves the files in place. You can stop pickup at any time.

## When information leaves your device

- **Offline review.** The browser download includes its file readers. Reviewing a return needs no network request. Opening links, obtaining downloads and visiting provider websites use the internet.
- **Connected collection.** When you request a connection, the desktop helper opens a separate temporary browser session for the selected provider. Sign in and handle passwords, OTPs, CAPTCHAs and consent on the provider’s site. ITRSnap does not request or store your portal password. The helper checks page content and controls for sign-in status and available reports. It can request reports and years based on your selections and the activity detected in your workspace. The provider sees those requests. The helper reads supported downloads locally for your review. It does not upload your workspace to the provider.
- **Regular browser.** A manual link opens the provider’s website in your browser, where your usual profile and cookies may apply. For these sessions you choose the reports to download and import.
- **Websites and software outside ITRSnap.** Sites may receive your IP address, device information, cookies, sign-in details and the actions you perform there. Browser extensions, operating systems, cloud folders and backup services have their own settings. Use a trusted device and store private documents outside shared or synced locations.

### Services you may use

The applicable provider notice depends on your account, plan and country. Check the notice on the site you visit, including any redirects to government reporting services.

| Action | Relevant notices |
| --- | --- |
| Get an app release, view code or report a problem | [GitHub](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement) |
| Use a supported desktop browser | [Chrome](https://www.google.com/chrome/privacy/) and [Microsoft Edge](https://learn.microsoft.com/en-us/microsoft-edge/privacy-whitepaper) |
| Review government records, including AIS and Form 26AS | [Income Tax Department](https://www.incometax.gov.in/iec/foportal/using-the-portal/webSitePolicies) and the notices on AIS and [TRACES](https://traces61.tdscpc.gov.in/app/) |
| Get broker statements | [Groww](https://groww.in/pages/privacy-policy) and [Zerodha](https://zerodha.com/privacy-policy/) |
| Get equity plan and brokerage statements | [Morgan Stanley](https://www.morganstanley.com/privacy-pledge) for Shareworks, Morgan Stanley at Work and E*TRADE, and [Fidelity](https://www.fidelity.com/privacy/overview) for NetBenefits |

Project maintainers may use [SignPath](https://signpath.io/privacy-policy) to sign release software. Signing concerns build artifacts and release metadata. No user tax documents are needed for it, and the app does not contact SignPath to process a return.

## What stays on your device

| Item | What to expect |
| --- | --- |
| **Save encrypted** | Each `.itrsnap` file is an independent encrypted copy. It can include amounts, records, answers, notes, decisions and fingerprints of documents and detected identifiers used for matching. Treat these fingerprints as sensitive. Source files, their filenames, file-unlock passwords and temporary FAST-DS comparisons are excluded. Anything you type into saved notes is included. Keep your passphrase separately. |
| **Save review** | Text reviews are unencrypted and can contain dates, issuers, amounts and findings. |
| **Save original locally** | The original file retains its existing protection. ITRSnap does not add encryption. |
| **Connected downloads** | End the session to request cleanup of temporary downloads. A crash or interruption may leave copies behind. Files saved in Downloads, exported copies and files downloaded in your regular browser persist independently. |

Close the workspace and end connected sessions when finished. To remove saved data, delete the copies you no longer need, including exports, downloads, temporary files and any synced or backed-up copies. Starting a new return or uninstalling ITRSnap does not erase these files. Keep any originals you need for your records.

## Support and privacy concerns

Public GitHub issues are visible to everyone. Report bugs only with invented figures. Never send personal records, credentials, screenshots of real accounts, encrypted saves or report files. For a security or privacy concern use [private reporting](https://github.com/adarshsharma-ops/ITRSnap/security/advisories/new) with a fictional example. See the [Security policy](SECURITY.md) and [Code signing policy](CODE_SIGNING.md) for details.

Changes to this policy are recorded in the [public revision history](https://github.com/adarshsharma-ops/ITRSnap/commits/main/PRIVACY.md).
