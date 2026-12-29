# ITRSnap

**Check an Indian income tax return on your own computer.** Compare Form 16, AIS and Form 26AS, review investment income, and look for gaps in past foreign asset disclosures. Start with the fictional example to see how the checks work.

## Downloads

[Code signing policy](CODE_SIGNING.md) · [Privacy policy](PRIVACY.md) · [Report a security issue](SECURITY.md)

The desktop versions include Node.js. You do not need to install it separately, use a terminal or build the app yourself.

| Download | How to install |
|---|---|
| [Mac · Apple Silicon](https://github.com/adarshsharma-ops/ITRSnap/releases/latest/download/ITRSnap-macOS-arm64.pkg) | Open the package and follow Installer. Launch ITRSnap from Applications. |
| [Mac · Intel](https://github.com/adarshsharma-ops/ITRSnap/releases/latest/download/ITRSnap-macOS-x64.pkg) | Open the package and follow Installer. Launch ITRSnap from Applications. |
| [Windows · x64](https://github.com/adarshsharma-ops/ITRSnap/releases/latest/download/ITRSnap-Windows-x64-Setup.exe) | Run Setup for your Windows account. Open ITRSnap from the Start menu. |
| [Browser · offline HTML](https://github.com/adarshsharma-ops/ITRSnap/releases/latest/download/ITRSnap.html) | Save the file and open it in a current desktop browser. No installation is needed. |

**Choosing a Mac download** — Open the Apple menu → About This Mac. Choose Apple Silicon if you see an Apple M-series chip, or Intel if you see an Intel processor. The apps require macOS 13.5 or later. Installation to Applications may require administrator approval. The Windows installer targets 64-bit Windows 10 and 11.

**Before you install** — These community builds have no verified publisher certificate. The installers are unsigned. The Mac apps have ad hoc signatures and no Apple notarisation. Your system may warn or block installation. Check the [release notes and SHA-256 checksums](https://github.com/adarshsharma-ops/ITRSnap/releases/latest) before opening a download. If installation is blocked, use the offline browser app and keep your security settings enabled.

**Connected features** use an installed copy of Chrome or Microsoft Edge. Without either browser, choose the offline option or open the HTML download to import documents manually.

[Build from source](#build-from-source) · [MIT license](LICENSE)

> **Independent early release.** This is a review tool for individuals. It cannot file a return, pay tax, submit a response or confirm FAST-DS eligibility. Check the original documents and validate figures using the [official utility](https://www.incometax.gov.in/iec/foportal/downloads/income-tax-returns). For complex cases, seek qualified advice.

## Try it in a browser

1. Download **ITRSnap.html** from the release and open the saved file in a current desktop browser. No account, server or installation is needed. The browser app runs offline.
2. Choose **Explore an example** to try fictional records, or start a personal return with **New return**. Add your documents under **Documents**.
3. Follow the prompts for missing information. Compare the detected figures with your statements before accepting them.
4. Choose **Save encrypted** before closing. Keep your passphrase and originals separately. Temporary reference documents and the year-by-year review are excluded from the encrypted save.

**Protect your information.** Use a private computer and a folder outside cloud sync. Never attach tax documents, app saves, identity numbers, real screenshots, passwords or logs containing personal details to GitHub. Any text review you export is unencrypted. See [privacy and files](#privacy-and-files) and [security reporting](SECURITY.md).

| Task | Coverage |
|---|---|
| Prepare a return | FY 2025–26, AY 2026–27. Selected salary, interest, capital gains, business and other income fields. See [reliability boundaries](#reliability-boundaries). |
| Review foreign assets | Compare five assessment years with available government reports and Morgan Stanley or Fidelity exports. Check [FAST-DS 2026](#fast-ds-2026) for limits. |
| Review a correction or notice | Organise differences and prepare a draft for review. Submit through the official portal yourself. |
| Collect statements | The browser edition supports local files. The optional desktop helper can attempt guided downloads in a separate browser session. |

Tax rules and provider instructions were last reviewed on 28 December 2026. There is no live rule feed. Existing Taxfold saves use the same encrypted format.

## Desktop helper

Open the installed app from Applications on Mac or the Start menu on Windows. The app starts a local workspace. Connect only when you want to request statements. Enter account credentials and approvals on the provider website yourself. Live portal layouts can change, so manual import remains available.

Save your work and keep the original files before quitting or upgrading. Reopen a saved return with **Open**. On Mac, quit ITRSnap before running the new package. On Windows, close it before running the new installer.

## Which files do I need?

1. On **Documents**, select any income sources you already know about or start with your files. Expand checklist rows to see which report to request and why. As new evidence comes in, the checklist adapts. A sale in AIS can reveal a missing gains report. A stock award can prompt a payroll check.
2. Drag in several files at once or use the provider menu. Use one taxpayer per return. If a PDF or ZIP is locked, enter that document’s password locally. Use **Retry** to specify a type when a layout is unclear. Rejected files contribute nothing. Add them again if you reopen a save.
3. Expand **Your files** to see the extracted amounts and sources. Confirm missing values, conflicts or uncertain classifications. ITRSnap skips exact duplicates, compares common totals and checks readable taxpayer IDs and years. It avoids automatically adding an RSU benefit to payroll twice. It keeps sale proceeds separate from gains. Look for missing employers, accounts, corrections and partial periods yourself.
4. Check **Proposed totals** before choosing **Use these figures**. The filing plan shows the resulting estimate where supported. Use **Add other income** for anything the documents missed. Review unresolved or complex items with a professional.
5. Use **Save encrypted**. Open the saved copy before closing the tab. Keep original evidence separately. Validate, submit and verify through the [department portal](https://www.incometax.gov.in/iec/foportal/) or [official utility](https://www.incometax.gov.in/iec/foportal/downloads/income-tax-returns). Save the official acknowledgement.

## Sign in and collect

The desktop app opens **Documents** for FY 2025–26. For other years or tasks, choose **Another year or FAST-DS** first. You have two sign-in options.

- **Choose folder & sign in** opens your usual browser after you select an empty private folder. Select **Login** on the [official homepage](https://www.incometax.gov.in/iec/foportal/). Download the listed reports to that folder or move them there from Downloads. Keep Documents open. ITRSnap reads new supported files locally for up to ten minutes and stops when the selected reports are read. **Check folder now** checks the same folder again. **Stop watching** ends pickup and keeps the files already read in this window.

  In FAST-DS, **files checked** counts downloads examined. **Matched** counts each requested report and year once. A matching filed return for AY 2026–27 alone shows **1 of 9 matched** in the five-return plan. Duplicates, pre-filled data and ITR-V acknowledgements do not fill those slots. Match status alone cannot establish which version was filed or whether the return is complete. Switching years or leaving Documents stops pickup. Files stay on disk. You can also sign in without folder access and drop the reports into Documents.
- **Try automatic fetch** opens a separate assisted window. Complete sign-in and any OTP or approval there. ITRSnap looks for the dashboard and then tries to request the selected reports. Use **Choose after sign-in** if you prefer to decide later. This experimental option depends on portal access.

Once collection finishes or you skip an unavailable report, check any unread files. ITRSnap compares the available figures and highlights missing evidence. For example, a salary entry without a certificate prompts you to get [Form 16 from payroll](https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-1). You can review the amounts without adding a file. Check all employers and accounts, including activity absent from the portal. The offline HTML edition supports manual imports only.

- **File or review an ITR** → **Get my reports** requests AIS, Form 26AS and prefill for one selected year. The FY 2025–26 return imports missing reports for review and reconciliation. FY 2021–22 through FY 2024–25 support document review only. Earlier amounts cannot feed this year’s calculator.
- **FAST-DS 2026** → **Five ITRs + foreign asset reports** → **Get missing reports** looks for AY 2022–23 through 2026–27 and calendar years 2022 through 2025. You can choose just the foreign reports or a single ITR instead. For each unambiguous year the five-return plan prefers the [uploaded JSON](https://www.incometax.gov.in/iec/foportal/help/how-to-know-the-itr-status) if offered, with the full ITR PDF as fallback. For multiple versions, check the filing history and supply the final applicable return yourself.
- For foreign records, follow **AIS → Compliance Portal → Reports → Foreign Assets Information**. Select the calendar year and download its PDF. Approve any confirmation yourself. After collection, you can unlock multiple downloaded government reports together on your device. The [department’s user guide, mirrored copy](https://a2ztaxcorp.net/wp-content/uploads/2026/07/Foreign-Assets-Information-User-Guide_v1.0.pdf#page=7) explains the password format and coverage from CY 2022. Some years or accounts can be unavailable. Skip missing reports to continue.
- **Reference documents** are temporary. Keep originals separately. **Save original locally** is available in compatible browsers and writes the source without adding encryption. **Save encrypted** excludes reference documents, the year-by-year checks and answers to those checks. **Save review** creates an unencrypted text file, which the desktop helper puts in Downloads. Store it privately.
- Your usual browser keeps sign-in separate. The optional FAST-DS extension runs only on request. The desktop app cannot access that session. The [department API](https://www.incometax.gov.in/iec/foportal/api-specifications) uses separate authentication and consent.

Groww and Shareworks retain **Sign in & collect**. Connected collection is experimental and tested against simulated pages. ITRSnap looks for visible report controls and supported years and formats. It does not read passwords, accept declarations, initiate trades or file returns.

| Provider | What ITRSnap tries after sign-in |
|---|---|
| [Income Tax Department](https://www.incometax.gov.in/iec/foportal/ais-faq) | Collect remaining AIS, [Form 26AS](https://traces61contents.tdscpc.gov.in/en/faq-taxpayer-26AS-general.html) and pre-filled JSON. Use the selected FY for AIS and its corresponding AY for 26AS and prefill. For FAST-DS, collect up to five filed returns and four Foreign Assets Information reports. |
| [Groww](https://groww.in/blog/post-trade-analysis-on-groww) | Look for stock and mutual fund capital gains, F&O tax and dividend reports. Income choices and detected evidence determine the list. If there are no investing clues, all four appear. Check for missing activities before signing in. |
| [Standalone Shareworks](https://www.morganstanley.com/atwork/employees/support/support-center/how-do-i-produce-a-statement-summary-of-my-account) | Look for the activity report for 1 April 2025 to 31 March 2026 and a separate holdings report for 1 January to 31 December 2025. Use only for participant plans that permit this. Linked brokerage accounts need a separate export. |

Leave **Documents** open. Watch each report’s status and use **Pause**, **Skip this report** or **End session** when needed. Some pages require OTP, CAPTCHA, a declaration or a prompt before leaving the portal. Complete these yourself. If controls, dates, format or the account are ambiguous, finish the report in the provider window, or skip it and upload a regular browser export. Downloads delivered by email and some third-party download hosts need manual import. A locked file can still need a document password. A report marked **Read** can contain only some of the figures needed.

If the tax portal displays **Permission Denied**, assisted collection stops without retrying. Choose **Import downloads** if shown. Use **Choose folder & sign in** or sign in without a folder to switch to your usual browser. ITRSnap keeps your task and year. If you also see the refusal in your usual browser, check the department’s [browser requirements](https://www.incometax.gov.in/iec/foportal/using-the-portal/browser-support) and contact the [e-Filing helpdesk](https://www.incometax.gov.in/iec/foportal/contact-us).

Manual pickup in a connected window is available for FY 2025–26. Click **Import downloads** for queued files before ending the session. Automatic pickup runs for up to ten minutes per selection. Ending the session closes the temporary provider window and requests deletion of temporary downloads. A crash can leave temporary data on disk. Keep originals separately.

### Download FAST-DS history in your usual browser

The optional **ITRSnap · FAST-DS downloads** extension supports desktop Chrome and Edge. It is experimental, runs locally and requires one installation. It is separate from the assisted window. Use only where permitted, with your own account.

1. In Documents select **Another year or FAST-DS → FAST-DS 2026**. Use Chrome or Edge as your default browser. Keep its download location set to the standard Downloads folder inside your home directory.
2. Choose a destination to open the local connection tab. If the extension is already connected, continue in the extension window. Otherwise the tab can offer a direct link to the official listing for that browser. Select **Install ITRSnap**, confirm the installation in the browser and return to the tab to connect. Your browser handles updates to store copies. A desktop update alone cannot update your browser.
3. **Availability in this build.** Chrome extension 0.3.1 awaits review and manual publication. This build keeps the Chrome link disabled and has no Edge listing. Use manual downloads or choose **Set up the extension once → Test an unpacked extension → Save extension folder**. For testing only, enable Developer mode in the [Chrome](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked) or [Edge](https://learn.microsoft.com/en-us/microsoft-edge/extensions/getting-started/extension-sideloading) Extensions manager, select **Load unpacked** and select the folder containing manifest.json. The [source folder](browser-helper) also works. Keep it in a permanent location. Refresh the local connection tab once after installation. If pickup has expired, start a new batch from Documents. To update an unpacked copy, reload the updated folder or replace an older separate copy. Do not run two copies at once. You can disable or remove the extension in the browser’s Extensions manager.
4. Under **Save and compare automatically**, select **Use a private Downloads folder**, **Choose my own folder** or **Use watched folder with extension**. Allow writes if choosing your own destination. ITRSnap opens a local connection tab in your default browser. Keep it open along with Documents and the extension window.
5. In the extension, confirm the selected report group. Choose **Allow & sign in** only if you started this batch. Approve temporary portal and download access, then use **Login** on the [official homepage](https://www.incometax.gov.in/iec/foportal/) in the tab the extension opened. Complete verification yourself. Once the extension detects a signed-in dashboard, it starts the selected batch automatically. There is no code to paste. Keep the portal tab active and review browser and portal prompts yourself.
6. Watch **FAST-DS reports** in Documents. **Saved** in the extension confirms a browser download. ITRSnap checks the contents separately and compares readable records as they arrive. Unlock protected PDFs under **Reference documents**. Check the filing version, missing years and comparison in the worksheet. These records stay out of the current return.

[Chrome’s download API](https://developer.chrome.com/docs/extensions/reference/api/downloads#type-FilenameSuggestion) limits suggested names to the default downloads directory. The extension saves reports in a new `ITRSnap-<code>` subfolder there. For another destination, the desktop app copies each file under a unique name, verifies the copy and then removes that temporary download. It leaves existing files alone. This works for supported ITR JSON or PDF and Foreign Assets Information PDF files up to 20 MB each. Use a private, unsynced destination.

**If no extension window opens**, check the connection tab and confirm that the extension is enabled in your default browser. Close any old extension window, stop pickup and start a new batch. If a portal opens a separate tab without a traceable connection to the original tab, the extension cannot safely follow it. Use **No extension window? → Switch to manual connection**, close the previous helper and run the extension from the signed-in tab with the optional folder code. You can run it on **AIS → Compliance Portal → Reports → Foreign Assets Information** for foreign reports only.

**If a report is missing**, check browser settings, prompts and both folders. Blocked, renamed or unrecognised downloads may need manual import. Each run requests the selected group again. Stop pickup before switching taxpayers. Automatic pickup ends after ten minutes or when you leave Documents, change plans or receive the full batch. The extension checks that the connection is still open before requesting reports. An action already underway may finish. Starting from the toolbar with a manual code uses independent timers. Stop both ends in that case.

**Without desktop pickup**, use the toolbar extension after login. Leave its manual code blank for ordinary browser downloads. **Requested** means the extension clicked a report control. Drop the saved files into Documents together. Use this option with the HTML-only edition. See [Privacy](PRIVACY.md) for permissions. With a matching Playwright Chromium installed, run `npm run test:extension` for isolated end-to-end tests with synthetic portal pages, permission grants, a temporary loopback connection and test folders.

#### Releasing the extension with a desktop build

Run `python3 tools/extension_store.py` to generate `dist/ITRSnap-extension-<version>.zip`. The desktop workflow also prepares the ZIP as the **Browser-store-upload** artifact. It includes the MV3 manifest at the root, the browser helper, generated compass icons and the licence. Use the ZIP only for publisher uploads. A public GitHub download cannot replace a store installation.

Submit the same reviewed package to the [Chrome Web Store](https://developer.chrome.com/docs/webstore/publish) and [Microsoft Edge Add-ons](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension) under the project publisher's accounts. Include a current public privacy policy, accurate data use and permission explanations, screenshots with synthetic data and instructions for review. The extension has one purpose, collecting selected FAST-DS reports locally. The loopback script links a pending desktop pickup. Active tab and scripting allow the toolbar flow and visible report selection. The optional tax and AIS origins support the authorised sign-in flow. Optional download management routes that batch to its local folder.

The source pins the submitted Chrome ID in `portal/stores.cjs`. Keep each browser’s `published` flag false until the item is public. After publication, verify the publisher, official listing and installed extension ID. Confirm the 32-character ID in `submitted`, set only the matching `published` flag to true and rebuild the desktop packages. Test the connection in a clean profile on each OS. For future updates increment `browser-helper/manifest.json` and submit to the existing listings so the IDs stay the same. Verify the new release works with existing desktops before shipping features that require it. Publishing, review and the browser's update schedule are separate from the desktop build.

### Providers that use a regular browser

ITRSnap uses a standard browser link for [Zerodha](https://zerodha.com/terms-and-conditions/), [Fidelity NetBenefits](https://www.fidelity.com/terms-of-use), [E*TRADE](https://us.etrade.com/l/f/agreement-library/client-agreement) and [Morgan Stanley at Work brokerage plans](https://us.etrade.com/l/f/agreement-library/msaw-stock-plan-account-non-us). Their access terms restrict automation or require approval. This prototype has no provider approval. These providers are independent of ITRSnap.

In compatible browsers, use **Choose an empty folder** before downloading. Choose a private, empty local folder for this taxpayer and save statements into it using your regular browser. ITRSnap picks up new supported files while Documents is open for up to ten minutes. No existing documents or subfolders are imported. **Stop watching** ends pickup. Files remain on disk. If your browser lacks this feature, drag the files onto ITRSnap.

| Source | What to collect |
|---|---|
| Payroll or HR | Form 16 Parts A and B for each employer, plus payslips and stock benefit breakdown. Verify gross salary at Part B 1(d). |
| Income tax portal | AIS or TIS for FY 2025–26, Form 26AS and prefill for AY 2026–27. For a correction, add the earlier filed ITR JSON. |
| [Zerodha Console](https://console.zerodha.com/reports/taxpnl) | [Tax P&L](https://support.zerodha.com/category/console/reports/taxation/articles/i-need-a-profit-and-loss-report-for-a-tax-audit-where-can-i-get-this-from), all four quarters and applicable segments. Check for dividends already included. |
| [Groww](https://groww.in/blog/post-trade-analysis-on-groww) | Under Reports & statements, request stocks and fund capital gains, F&O tax and dividend reports as applicable. |
| [Morgan Stanley at Work](https://www.morganstanley.com/atwork/employees/login) | Choose your plan. Shareworks has Activity statements. For former StockPlan Connect check Activity and Documents. [E*TRADE](https://www.morganstanley.com/cs/pdf/et_account_management_etrade_com_non_us_english.pdf#page=4) has plan confirmations, benefit history and sold lots. |
| [Fidelity NetBenefits](https://www.fidelity.com/stock-plan-services/global/faqs-your-account) | Check the stock plan transaction history and Statements & records for releases, trade confirmations, costs and dividend withholding. |
| Other brokers, funds or plans | Export realised gains, costs, sales, awards and dividends from each provider. Use CSV or Excel when available. |
| Banks, clients and business records | Compare annual interest certificates, client tax certificates and final accounts manually. Enter taxable totals separately. |

For foreign assets, collect **calendar 2025 holdings** separately from **April 2025 through March 2026 income**. A US calendar-year statement may miss January through March 2026. Include sales to cover tax, foreign withholding and lot costs. Verify the exchange rates and the income already included in salary.

## Upload limits

Up to 32 files, 20 MB each. Use selectable-text PDFs, CSV, TSV, TXT, unencrypted XLSX, readable JSON or a ZIP containing one TXT, CSV or PDF. Scans, older XLS, encrypted AIS JSON and some custom layouts need another export or manual review. Try an AIS PDF or CSV. The parser reads selected fields, never a complete ITR or all transaction types. A recognised file does not establish that every row was captured.

## If you already filed

| Situation | Where to start |
|---|---|
| The return omitted income | Use **Check my figures** to compare what you filed with what your records show. Under **Fix a return**, check whether a revised return is available. |
| The department calculated an amount differently | Compare the intimation against the filed return and evidence. Review the [rectification options](https://www.incometax.gov.in/iec/foportal/help/perform-rectification-faq). |
| Your tax credit is missing | Match by deductor against Form 26AS. A reporting error can require [action by the employer or bank](https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/tax-credit-mismatch). |
| You received a notice | Authenticate it with the department. Add a notice and enter its exact response date. Save a separate calendar reminder. Drafts are working notes and preview edits are temporary. No automated monitoring or response occurs. |
| You have foreign shares or accounts | Use **Foreign assets** for employee stock, accounts, sale costs, dividends and withholding. For this return, check calendar 2025 holdings and FY 2025–26 income separately. The worksheet never adds figures to salary or claims foreign tax credit. |

## FAST-DS 2026

The [Form 1 FAQ](https://www.incometax.gov.in/iec/foportal/newdownloads/form1/of%20fast-ds-faq) gives **31 December 2026** as the deadline. Verify the live portal promptly if you may have an omission. A foreign holding by itself does not establish an omission or eligibility. [Supplementary FAQ 68](https://www.incometaxindia.gov.in/documents/d/guest/supplementary-faqs-fast-ds-pdf#page=5) describes one situation where a valid revision can resolve the issue.

1. Open **FAST-DS 2026**. Use **Get five years of records** for assisted collection or drag files onto **Compare foreign assets and income**. Add Morgan Stanley or Fidelity activity and year-end holdings using CSV, XLSX or a readable tabular PDF. For earlier years, export the broker records yourself. Use a single taxpayer’s files, up to 32 reference files of 20 MB each. A readable full ITR-2 or ITR-3 JSON is best. Scans, wrapped tables and some provider formats need manual review.
2. Select a year and review the suggested next step. The [Schedule FA and FSI guide](https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-03/Step%20by%20Step%20Guide%20FA%20FSI.pdf#page=3) explains the reporting periods. For example, February 2025 activity is checked against FY 2024–25 for income and calendar 2025 for assets. Each event may appear in two checks. Never add their amounts. The five-year download range does not limit which years may matter.
3. The report from other tax authorities can identify an account, balance or annual payment. ITRSnap compares these separately with readable FA bank, custody and equity entries and corresponding calendar-year activity. The information may be incomplete. Review unknown institutions, different names, currency conversion and any account the report leaves out. The app does not submit feedback to the portal.
4. **Dated match** describes the specified fields only. **Annual total agrees** cannot confirm any individual transaction. **Possible gap** calls for checking the original documents, including revisions, before concluding that anything was omitted. A sale amount cannot establish a taxable gain. Verify vesting against Form 16 and payroll. The list covers up to 2,000 activity rows per broker file, 5,000 accepted transactions and 2,000 government rows per review. Split larger exports and review any partial results.
5. Record your finding only after checking the entry. Findings and government amounts never change your ITR, estimate or Form 1 automatically. No return, feedback or declaration is filed.

- Use the optional checks only if you want to explore a possible gap. Start by comparing overseas statements with the latest applicable return. If you found nothing missing, you can stop. If you found a gap, check your residency history and any specific legal restrictions. Leave uncertain answers open and ask a tax adviser to review them.
- **What ITRSnap found** shows matching years, schedule headings and clearly labelled tax residence when readable. The app keeps these cues in memory while the documents are open. A login, a schedule heading or a status label cannot establish whether disclosures were complete. Even the [official Form 1](https://www.incometax.gov.in/iec/foportal/newdownloads/form%201%20of%20fads-um) asks you to identify the assets and income.
- Open **Estimate the cost** if you have verified amounts. Use verified Rule 3 values as of 31 March 2026. A Schedule FA closing balance may be the wrong amount.
- Enter totals or choose **Add item** to list past omissions across years. Each item needs a nickname, years, category, amount and evidence reference. The item list replaces the three manual totals while active. The verified overlap adjustment still applies. Record an asset once across years. Removing the last item restores the manual totals.
- The estimator tests the published Category A and B limits separately. For the inputs reviewed, it estimates 30% plus a matching amount on A, and a single ₹1 lakh fee for B when present. These calculations do not establish eligibility, valuation, immunity or the payment amount.
- Record dates from the verified Form 1 receipt, Form 2 order and Form 3 acknowledgement. Check the payment dates against the order and the [Form 3 instructions](https://www.incometax.gov.in/iec/foportal/newdownloads/form3-um). Retain Form 4 separately.

## Privacy and files

The [Privacy policy](PRIVACY.md) explains what stays on your device, what providers see when you connect, and how to remove saved data.

The app holds working figures in the tab. **Save encrypted** downloads a new `.itrsnap` file. Use a private folder outside cloud sync. Confirm your download and reopen the file before closing your only copy. You need your passphrase to reopen the file. There is no password recovery. Each download is independent.

Encrypted copies include the extracted amounts, decisions, holding records and statement fingerprints. ITRSnap omits imported source files, their filenames and file-unlock passwords. It does not collect login passwords, send your return to a server, run analytics or maintain a browser database. The helper saves encrypted ITRSnap exports to your Downloads folder. Provider downloads in the temporary window are cleared on normal session close. Official links and provider windows use the internet. Clipboard contents, browser extensions, synced folders, printouts, the unlocked tab and original documents remain outside the app's protection. Keep sensitive files away from the source folder. Do not commit them.

### Optional manual totals import

**Import totals** previews a ITRSnap CSV, a JSON map or row array, or a partial comparison with a supported AY 2026–27 ITR JSON. A CSV can look like this.

```csv
source,key,amount
records,salary,1500000
reported,salary,1500000
records,interest,24000
reported,interest,25000
filed,interest,20000
```

Use whole rupees without thousands separators. Repeated keys in the same source are summed. Applying an import replaces the listed cells. If the example is open, applying an import starts a clean personal return. Valid keys appear under each row in **Check my figures**. Never treat sale proceeds as capital gains or business turnover as profit.

The ITR JSON reader extracts selected salary and credit totals for ITR-1 through ITR-4 plus the 112A field on ITR-1 and ITR-4 when present. It cannot reconstruct a complete return. For statements, use Documents. Pasting Form 16 text is an alternative in the manual salary guide.

## Reliability boundaries

The calculation is a **review estimate** for ordinarily resident individuals under 60. Use pre-classified, non-negative taxable amounts. A missing figure may be treated as zero unless explicitly flagged. Results exclude late filing fees and interest, employer NPS, HRA and other salary exemptions, foreign tax credit, property, loss set-offs, surcharges and tax audit decisions. The app pauses estimates for several unsupported cases. It cannot identify every exception. The old regime may be unavailable, including for certain late filings. Use the [current-year department guidance](https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-1).

All tests use synthetic figures. The outputs have not been independently certified, validated against a live return or audited for production use. For disputed notices, foreign disclosures, audits or complex transactions, have a CA or tax lawyer review the underlying documents.

## Build from source

Use Node.js 24 and npm. The browser release uses a local PDF worker and ZIP reader. The build does not need any real files, account credentials or API keys.

```sh
git clone https://github.com/adarshsharma-ops/ITRSnap.git
cd ITRSnap
npm ci --ignore-scripts
npm run build
npm test
```

Open the generated **ITRSnap.html** from the project folder. The bundled libraries and their notices are rebuilt from the locked npm versions. The app code is included under the [MIT license](LICENSE). Bundled third-party software retains its [own licenses](vendor/NOTICES.txt). The optional helper uses Playwright Core under its own license. See [research notes](RESEARCH.md) for other tools and limitations.

### Run the optional helper

```sh
npm ci --prefix portal --ignore-scripts
npm start
```

The helper opens the app in its own window. On Windows you can also use **ITRSnap.cmd** after installing the dependencies. On macOS with Python 3 and Apple Command Line Tools you can run `python3 tools/mac_app.py` and open the resulting **ITRSnap.app**. The local build has an ad hoc signature and no Apple notarisation.

### Tests and packaging

With Chrome or Edge and both sets of dependencies installed, run `npm run test:ui`. The browser tests use fictional data and mock portal pages. For the portal-specific tests and package manifest check, run `python3 tools/package.py --check --test-portal`. On macOS you can also run `swift tools/example-pdf.swift` before the browser tests to include a password-protected Form 16, and `ITRSNAP_LOCK_TEST=1 node tests/history.cjs` for locked government PDFs.

### Build a desktop installer

Use a clean checkout on the target platform, build the HTML, and install the portal dependencies as above. Run `python3 tools/stage_desktop.py` on macOS or `python tools/stage_desktop.py` on Windows. This downloads the matching [Node.js 24.24.0 runtime](https://nodejs.org/dist/v24.24.0/), validates the archive against a pinned SHA-256 digest, and stages only the runtime, license and selected application files. Use a fresh staging folder for each build.

- On a Mac with the Apple Command Line Tools, run `python3 tools/mac_release.py --test` on each target architecture. This creates a script-free installer for Applications, verifies the extracted contents and launches the extracted app offline.
- On Windows x64 with PowerShell 7, .NET Framework 4.x and Inno Setup 6, run `./tools/windows/Build.ps1` from PowerShell. The automated installation, launch and uninstall checks run only on a fresh GitHub-hosted runner.

The [desktop workflow](.github/workflows/desktop.yml) builds the three installers on native runners. Follow the [Code signing policy](CODE_SIGNING.md) for manual release approval. Review their test results and hashes before publishing a release. Distribute a fresh runtime when Node.js security updates become available. Authenticated provider sessions are outside the automated tests.

## Contribute

See [CONTRIBUTING.md](CONTRIBUTING.md) for synthetic test examples, checks and review guidelines. The most useful reports describe a repeatable issue using entirely fictional inputs. Use [private vulnerability reporting](SECURITY.md) for security problems.
