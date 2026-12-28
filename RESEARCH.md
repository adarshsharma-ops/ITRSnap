# Existing tools and the filing boundary

Reviewed on 28 December 2026. This comparison is based on public documentation and selected source code. No personal information or live returns were used to test third-party products.

| Tool | Useful capability | Why it falls short for this use case |
|---|---|---|
| [Department Common Offline Utility](https://www.incometax.gov.in/iec/foportal/downloads/income-tax-returns) | Official Mac download for AY 2026–27, ITR-1 to ITR-4, prefill, validation and submission | Free official software. I found no open-source licence. Separate portal processes apply to notices, rectification and FAST-DS. |
| [FreeFile ITR](https://github.com/rohitthink/freefile) | Open-source desktop workflow for freelancers, ITR-3 and ITR-4 | The [browser automation](https://github.com/rohitthink/freefile/blob/5a71eb5acc2d26e93be7b9eccd1234d6b3dd4327/backend/automation/portal.py#L159-L230) can skip fields, attempt to enter total deductions in a single field and mark completion without checking an official acknowledgement. |
| [itr-wala](https://github.com/karanb192/itr-wala) | Tested, deterministic Python calculations and form guidance | The project excludes revised returns and says documents sent to the AI are processed off-device. |
| [indian-ca-skill](https://github.com/Piyusinha/indian-ca-skill) | Reviews stock awards, earlier filings, notices and FAST-DS questions | It is a Claude Code workflow. It does not file, pay or verify. |
| [OpenTax](https://github.com/Nootus/OpenTax) | Components for a tax engine and JSON generation | Its [backend documentation](https://github.com/Nootus/OpenTax/blob/main/api/README.md) describes ITR-1 output. I found no demonstrated support for this entire combination of activities. |

No project reviewed demonstrated independent verification across this full set of tasks. For now, ITRSnap prepares checks for the taxpayer. Use the [official utility](https://www.incometax.gov.in/iec/foportal/help/offline-utility) for validation and filing. Handle replies through [e-Proceedings](https://www.incometax.gov.in/iec/foportal/help/respond-to-e-proceedings) or the service named in the actual notice.

## What a production release would need

- Compare supported calculations and full schedules against official outputs for a large set of synthetic returns and have a qualified reviewer approve the annual rules. Version each year separately, including the [transition to the 2025 Act](https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/income-tax-returns).
- Verify every imported amount against its source. Expand statement and broker parsers only with format-specific tests. Keep original, revised and processed figures separate.
- Review the department’s [intermediary categories](https://www.incometax.gov.in/iec/foportal/help/eri/servicesavailable) and [API specifications](https://www.incometax.gov.in/iec/foportal/api-specifications) before offering direct submission or distributing a filing utility. Capture the actual acknowledgement and verification result.
- Require an informed decision before sending any response. The [e-Proceedings FAQ](https://www.incometax.gov.in/iec/foportal/help/respond-to-e-proceedings-faq) says a submitted reply cannot be edited. Where a CA must sign, as with [Form 3CA–3CD](https://www.incometax.gov.in/iec/foportal/help/statutory-forms/popular-form/form3ca-3cd-um), the software cannot replace that signature.
