// AY 2026–27. The user chooses a route and supplies dates from the actual notice.
const reviewLinks = {
  returns: 'https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/%20income%20tax%20returns-faq',
  finance: 'https://egazette.gov.in/WriteReadData/2026/271439.pdf#page=31',
  updated: 'https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/income-tax-returns',
  credit: 'https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/tax-credit-mismatch',
  rectification: 'https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/Raise%20Rectification%20Request-faq',
  notices: 'https://www.incometax.gov.in/iec/foportal/help/respond-to-e-proceedings',
  authenticate: 'https://www.incometax.gov.in/iec/foportal/help/how-to-authenticate-notice',
  defect: 'https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/prima%20facie%20adjustment-UM',
  demand: 'https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/response-outstanding-demand-UM',
  reassessment: 'https://wmstatic-prd.incometaxindia.gov.in/web/guest/w/section-148a-5'
};

function correctionsPage() {
  const paths = {
    revised: {
      label: 'My return has a mistake or omission',
      heading: 'Revised return · 139(5)',
      steps: [
        'Locate the original or belated return, filing date and acknowledgement. List every affected schedule.',
        'Review the full replacement return in the official utility. Recheck credits, tax due and any revision fee under section 234-I.',
        'For AY 2026–27, the window ends at the close of 31 March 2027 or on completion of assessment, whichever comes first. Verify current dates and eligibility before filing.'
      ],
      link: 'finance', source: 'Finance Act 2026, pp. 31 and 34'
    },
    rectification: {
      label: 'The department processed a figure incorrectly',
      heading: 'Rectification · 154',
      steps: [
        'Compare the intimation or order with the return and evidence already on record. Identify the precise error and the issuing authority.',
        'For an apparent mistake, review the available options for reprocessing, tax credit mismatch or return data correction.',
        'A new income source or additional deduction needs separate review. Seek advice on disputed interpretations and appeal deadlines.'
      ],
      link: 'rectification', source: 'Rectification guidance'
    },
    credit: {
      label: 'Tax paid or deducted does not match',
      heading: 'Tax credit mismatch',
      steps: [
        'Match Form 26AS against your TDS certificates, challans and credits claimed in the return.',
        'If a deductor reported TDS incorrectly, ask them to correct the statement and check the refreshed Form 26AS.',
        'Check your challan entries and processing status before considering revision or rectification.'
      ],
      link: 'credit', source: 'Tax credit mismatch guide'
    },
    defect: {
      label: 'I received a defective return notice',
      heading: 'Defect response · 139(9)',
      steps: [
        'Authenticate the notice and record the actual response deadline. Locate the defect code and the affected schedule.',
        'Open the notice in e-Proceedings. Review whether the defect applies and prepare the correction or the reasons for disagreement.',
        'Follow the response instructions in that notice and save the confirmation. An unresolved defect can invalidate the return.'
      ],
      link: 'defect', source: 'Defect response guide'
    },
    updated: {
      label: 'I want to review an updated return',
      heading: 'Updated return · 139(8A)',
      steps: [
        'Gather the last valid return and details of omitted income, prior payments, refunds and any proceedings.',
        'Check the statutory time window and exclusions. ITR-U cannot reduce tax liability or create or increase a refund.',
        'Have a professional check eligibility, restrictions, interest and additional tax before proceeding. The estimate here excludes these amounts.'
      ],
      link: 'updated', source: 'Updated return conditions'
    }
  };
  const chosen = Object.hasOwn(paths, d.correction) ? paths[d.correction] : null;
  const options = { '': 'Choose a situation…' };
  for (const [id, item] of Object.entries(paths)) options[id] = item.label;
  const guidance = chosen
    ? `<div class="mt"><h3>${esc(chosen.heading)}</h3><ol>${chosen.steps.map(s => '<li>' + esc(s) + '</li>').join('')}</ol>
        <div class="spread small">${external(reviewLinks[chosen.link], chosen.source)}
        ${d.correction === 'defect' ? button('Track notice', 'go:notices', 'link') : ''}</div></div>`
    : `<div class="box">First check where the error arose. A wrong entry in your return, a mismatch in Form 26AS and an error in a processing order have different remedies.</div>`;
  return `<div class="grid">
    <div class="stack">
      <section class="card">
        <div class="spread"><h2>Changes since filing</h2>${button('Review figures', 'go:reconcile', 'link')}</div>
        <p class="subhead">Compare your records with the return you filed for AY 2026–27. Verify each change against a source document.</p>
        ${changeTable()}
      </section>
      <section class="card">
        <h2>Before submitting a correction</h2>
        <div class="lined"><strong>Keep the original</strong><p class="muted">Save the return, acknowledgement and any processing order separately. Note the reason for each change.</p></div>
        <div class="lined"><strong>Check every affected schedule</strong><p class="muted">Changes can affect deductions, losses, foreign disclosures and tax credits. Recalculate in the official utility.</p></div>
        <div class="lined"><strong>Confirm the outcome</strong><p class="muted">Save the portal receipt, complete any required verification and follow up on open notices separately.</p></div>
      </section>
    </div>
    <div class="stack">
      <section class="card">
        <h2>Correction options</h2>
        ${select('correction', 'What needs review?', options)}
        ${guidance}
        <hr class="rule">
        <p class="muted small">These notes explain possible routes. Confirm eligibility and current deadlines before acting. ${external(reviewLinks.returns, 'AY 2026–27 guidance')}</p>
      </section>
      <section class="card">
        <div class="spread"><h3>Received a notice?</h3>${button('Open notices', 'go:notices', 'link')}</div>
        <p class="muted">Record its due date and the requested action. Check the portal for a separate response requirement.</p>
      </section>
    </div>
  </div>`;
}

function emptyNotice() {
  return { kind: '', title: '', received: '', due: '', details: '', notes: '', evidence: '',
    receipt: '', receiptRef: '', authenticated: false, done: false };
}

const reviewKinds = {
  defective: {
    label: '139(9) · Defective return',
    text: 'Match the defect code to the filed schedule. Check the correction requested or document why you disagree.',
    prompt: 'Defect code, affected field and proposed correction or reason for disagreement',
    guide: 'defect'
  },
  adjustment: {
    label: '143(1)(a) · Proposed adjustment',
    text: 'Check each proposed adjustment separately. Compare the filed amount, proposed amount and supporting record before you choose a response.',
    prompt: 'Each variance, the filed and proposed figures, and the evidence for your position',
    guide: 'defect'
  },
  intimation: {
    label: '143(1) · Processing intimation',
    text: 'Compare the department’s calculation with your filed return. Check for a demand, refund or apparent error and whether any response is required.',
    prompt: 'Filed figure, processed figure and the line in the intimation that differs',
    guide: 'rectification'
  },
  demand: {
    label: 'Demand or section 245 notice',
    text: 'Reconcile the order and payments in Response to Outstanding Demand. Confirming that the demand is correct prevents later disagreement through that option.',
    prompt: 'Demand, payments already credited, disputed amount and reasons for any difference',
    guide: 'demand'
  },
  documents: {
    label: '142(1) · Information request',
    text: 'List each request in the order it appears. Check whether the officer asks for a return, documents or both. Review scope and timing with a professional.',
    prompt: 'Numbered requests, matching records, missing documents and points requiring advice',
    guide: 'notices', review: true
  },
  scrutiny: {
    label: '143(2) · Scrutiny',
    text: 'Keep the complete notice and prior correspondence. Organise the records issue by issue and obtain professional review before responding.',
    prompt: 'Issues raised, related schedules, source records and open questions for your adviser',
    guide: 'returns', review: true
  },
  reassessment: {
    label: '148A or 148 · Reassessment',
    text: 'Check the exact section and the action specified. A show-cause notice and a request to file a return require different responses. Seek prompt professional review.',
    prompt: 'Exact section, information supplied by the officer, relevant dates and questions for your adviser',
    guide: 'reassessment', review: true
  },
  other: {
    label: 'Other communication',
    text: 'Identify the issuing authority, section and requested action. Confirm the response channel with the department or an adviser.',
    prompt: 'Section, action requested, supporting facts and unresolved questions',
    guide: 'notices', review: true
  }
};

function noticeCard(item, i) {
  const prefix = 'notices.' + i + '.';
  const kind = Object.hasOwn(reviewKinds, item.kind) ? reviewKinds[item.kind] : null;
  const choices = { '': 'Choose a notice type…' };
  for (const [key, info] of Object.entries(reviewKinds)) choices[key] = info.label;
  const status = item.done ? '<span class="tag">Review complete</span>' :
    item.authenticated ? '<span class="tag gray">In review</span>' : '<span class="tag warn">Verify source</span>';
  return `<section class="card">
    <div class="spread"><div class="flex"><h2>Notice ${i + 1}</h2>${status}</div>${button('Remove', 'remove:notice:' + i, 'bare danger')}</div>
    <div class="fields">
      ${select(prefix + 'kind', 'Notice type', choices)}
      ${field(prefix + 'title', 'Short description', 'text')}
    </div>
    ${kind ? `<div class="box${kind.review ? ' warn' : ''}">${esc(kind.text)} ${external(reviewLinks[kind.guide], 'Official guidance')}</div>` : ''}
    <div class="fields">
      ${field(prefix + 'received', 'Date received', 'date')}
      ${field(prefix + 'due', 'Response due', 'date', 'Copy the confirmed date if applicable.')}
    </div>
    ${check(prefix + 'authenticated', 'I verified this communication on the official portal.')}
    <hr class="rule">
    ${field(prefix + 'details', 'What the department asks for', 'text')}
    <div class="fields">
      ${field(prefix + 'notes', 'Facts and figures', 'textarea', 'Include dates, amounts and any differences.')}
      ${field(prefix + 'evidence', 'Supporting records', 'textarea', 'List each document and the point it supports.')}
    </div>
    <div class="spread">
      ${button('Prepare draft', 'draft:' + i)}
      <small>${kind?.review ? 'Working notes for professional review' : 'For review only. Nothing is sent.'}</small>
    </div>
    <hr class="rule">
    <h3>Follow-up</h3>
    <div class="fields">
      ${field(prefix + 'receipt', 'Acknowledgement date', 'date')}
      ${field(prefix + 'receiptRef', 'Masked receipt reference', 'text')}
    </div>
    ${check(prefix + 'done', 'I completed my review and any required response.')}
    <small>This marks your local task complete. Check the portal for the official status.</small>
  </section>`;
}

function noticesPage() {
  const count = d.notices.filter(item => !item.done).length;
  return `<div class="grid">
    <div class="stack">
      <section class="card">
        <div class="spread">
          <div><h2>Notice register</h2><p class="muted small">${count} open · ${d.notices.length - count} reviewed</p></div>
          ${button('Add notice', 'add:notice', 'primary')}
        </div>
        ${d.notices.length ? '' : `<div class="box"><strong>No notices recorded here</strong><p>Check Pending Actions on the e-Filing portal. Add one entry for each communication you want to track.</p></div>`}
      </section>
      ${d.notices.map(noticeCard).join('')}
    </div>
    <div class="stack">
      <section class="card">
        <h2>Check the original notice</h2>
        <div class="lined"><strong>Verify the source</strong><p>Use the department’s ${external(reviewLinks.authenticate, 'authentication service')} before acting on an email or letter.</p></div>
        <div class="lined"><strong>Read the deadline</strong><p>Use the date and time on the notice or a confirmed extension. Keep a separate calendar reminder. ITRSnap has no portal sync or alerts.</p></div>
        <div class="lined"><strong>Use the correct service</strong><p>Check ${external(reviewLinks.notices, 'e-Proceedings')} for notice responses or ${external(reviewLinks.demand, 'Outstanding Demand')} for demand details.</p></div>
      </section>
      <section class="card">
        <h3>Keep sensitive details out</h3>
        <p class="muted mt">Use short summaries and masked references. Leave PAN, Aadhaar, bank details and login codes out of your notes.</p>
        <div class="box warn">For scrutiny, reassessment, penalties or disputed amounts, ask a CA or tax lawyer to review the original notice promptly.</div>
      </section>
    </div>
  </div>`;
}

function noticeDraft(index) {
  const item = d.notices[index];
  if (!item) throw Error('Choose a notice to prepare a draft.');
  const kind = Object.hasOwn(reviewKinds, item.kind) ? reviewKinds[item.kind] : null;
  const value = (text, hint) => String(text || '').trim() || '[' + hint + ']';
  const lead = !kind || kind.review ? 'Working notes for professional review' : 'Draft response for review';
  return [
    lead,
    'AY 2026–27 · [Confirm the assessment year and reference against the original]',
    item.authenticated ? '' : '[Authenticate the notice on the official portal before relying on it.]',
    kind?.label || '[Check the exact notice type and section]',
    value(item.title, 'Subject of the communication'),
    'Received on ' + value(item.received, 'date received'),
    'Response deadline ' + value(item.due, 'check if applicable, including time and any extension'),
    '',
    'Matter raised',
    value(item.details, 'Summarise the request in the original notice'),
    '',
    'Facts to verify',
    value(item.notes, kind?.prompt || 'List relevant events and figures, one issue at a time'),
    '',
    'Supporting records',
    value(item.evidence, 'Identify each document and the relevant page or entry'),
    '',
    'Review before responding',
    '[' + (kind?.prompt || 'Confirm the section, action requested and appropriate response') + ']',
    '[Check every figure, remove unsupported statements and confirm the response channel.]',
    '[Add the specific response or request after review. Keep the portal acknowledgement.]'
  ].join('\n');
}
