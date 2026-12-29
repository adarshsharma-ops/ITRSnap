# Privacy policy

This policy covers the [ITRSnap project](https://github.com/adarshsharma-ops/ITRSnap), including its offline browser app, desktop app, optional desktop helper and **ITRSnap · FAST-DS downloads** browser extension. You can review documents without an ITRSnap account or an internet connection.

**Your return is processed on your device.** ITRSnap has no service that receives your workspace, login credentials or uploaded statements. The app includes no advertising, analytics or remote crash reporting. It does not sell or share personal data for marketing. The project does not operate a backup or password recovery service.

## What the app reads

When you type figures or choose documents, the app can process names, tax identifiers, accounts, financial amounts, employer details, securities, foreign assets, transaction dates and other information present in those files. It uses this information to prepare your review, compare sources, identify duplicates and highlight missing information. You decide which findings to use. ITRSnap does not file returns or send replies to authorities.

The tab holds the working return and unlocked information in memory. The app does not keep a browser database of returns. For ordinary folder pickup, choose an empty private folder for just this taxpayer. Paired downloads use the separate process described below. On the Documents screen, the app checks for new supported files in that folder for up to ten minutes. It skips subfolders and leaves the files in place. You can stop pickup at any time.

## When information leaves your device

- **Offline review.** The browser download includes its file readers. Reviewing a return needs no network request. Opening links, obtaining downloads and visiting provider websites use the internet.
- **Connected collection.** When you request a connection, the desktop helper opens a separate temporary browser session for the selected provider. Sign in and handle passwords, OTPs, CAPTCHAs and consent on the provider’s site. ITRSnap does not request or store your portal password. The helper checks page content and controls for sign-in status and available reports. It can request reports and years based on your selections and the activity detected in your workspace. The provider sees those requests. The helper reads supported downloads locally for your review. It does not upload your workspace to the provider.
- **Regular browser.** A manual link opens the provider’s website in your browser, where your usual profile and cookies may apply. For ordinary links you choose the reports to download and import.

## ITRSnap · FAST-DS downloads

The optional extension helps you request filed income tax returns and Foreign Assets Information reports from your own account. The government sites receive the navigation and report requests you initiate. The extension processes the information described below locally. It does not transmit your reports or portal activity to the developer.

- **Extension setup and updates.** The local connection page uses the browser type from the request to select an available Chrome Web Store or Microsoft Edge Add-ons listing. Opening a listing sends a normal visit to that store without a referrer, folder code or return data. Returning from the store can reload the local tab once. You approve installation in the browser, which handles store updates separately. ITRSnap does not change browser policies or search your browser profile.
- **Automatic connection.** Selecting a destination for a FAST-DS batch starts a temporary listener on `127.0.0.1` on this device. The desktop app opens a local page in your default browser. The extension’s connection script runs in isolation on the local path `/itrsnap-handoff-v1`. A one-time token in the URL fragment links the batch. The script removes the fragment after connecting. Browser and operating system records may retain launch URLs. The local service supplies a random folder identifier, report selection, expiry and temporary status key. The extension uses that key to report when it is ready, detects sign-in, finishes or stops. No portal cookies, login details, file paths, report contents or download history pass through the service. The link expires within ten minutes. Stopping pickup or leaving Documents closes it.
- **Portal access.** Approve only a batch you just started. For automatic pickup, the extension requests access to `www.incometax.gov.in`, `incometax.gov.in`, `eportal.incometax.gov.in`, `ais.insight.gov.in` and `compliance.insight.gov.in`. It follows the new portal tab and related tabs it can identify. When you start from the toolbar, it checks the selected tab and may also request access to the two Insight sites.
- **Page information.** The extension’s bundled scripts temporarily examine tab URLs, page text, labels, links, report rows and years. These can include taxpayer identifiers and financial details. The scripts use this information to detect sign-in, recognise consent or access restrictions, and find the controls for the reports you select. You handle sign-in and verification on the official site. The extension stops on denial. It keeps its queue in memory and does not read login field values, cookies or the contents of downloaded reports. If you enable pickup, the desktop app separately reads the saved reports on this device.
- **Optional download management.** Automatic connection or a manual folder code triggers a request for the browser’s downloads permission. This broad permission can expose metadata for concurrent downloads, including URLs, names and paths. The extension filters live events to identify the report that was just requested, suggest a name and check completion. It never searches download history, opens files or sends event data to a server. It requests removal of optional access when finished or closed. Check permissions after a crash. Leave the code blank for ordinary browser downloads.
- **Paired folders.** The desktop app creates a new folder inside Downloads for each pickup. The random code identifies that folder. Only the manual fallback copies it to your clipboard when you choose Copy code. The code may remain in clipboard history, folder names and browser download records. It grants no portal access. The app checks only expected report filenames there for up to ten minutes. In custom mode, you grant read and write access to your chosen destination. The app uses fresh names without listing or importing existing files there. It verifies each copy before deleting the corresponding temporary file. If interrupted, check both locations. Stop the extension and pickup separately when using the manual fallback. Reports retain their original protection. Keep the folders private.

**Limited Use.** The extension’s use of information received from Google APIs adheres to the Chrome Web Store User Data Policy, including its [Limited Use requirements](https://developer.chrome.com/docs/webstore/program-policies/limited-use). The extension uses and transfers data only to provide the report download and local pickup features you request. It does not sell data or use it for advertising, credit decisions or lending.

## Other websites and software

Sites may receive your IP address, device information, cookies, sign-in details and the actions you perform there. Browser extensions, operating systems, cloud folders and backup services have their own settings. Use a trusted device and store private documents outside shared or synced locations.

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
