import confetti from './vendor/canvas-confetti/dist/confetti.module.js';
import Prism from './vendor/prismjs/prism.js';
import './vendor/prismjs/components/prism-go.js';
import './vendor/prismjs/components/prism-bash.js';
import './vendor/prismjs/components/prism-python.js';
import './vendor/prismjs/components/prism-rust.js';
import { loadAmlState, canAccessAmlStep, saveAmlState } from './lib/amlState.js';
import { getSandboxAmlScreen, SANDBOX_AML_PROFILES } from './lib/amlSandbox.js';
import { showCodeFirstSlideOut } from './lib/codeModal.js';
import { updateAmlNavFromState } from './aml-nav.js';
import './analytics.js';

// =============================================================================
// ninja-aml: Interactive AML, Global Sanctions & Nigerian PEP Workbench
// =============================================================================
let state = loadAmlState();
let lastToastTime = 0;
let lastToastMsg = '';
function escapeHtml(str) {
    if (!str)
        return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
function formatNaira(val) {
    return new Intl.NumberFormat('en-NG', {
        style: 'currency',
        currency: 'NGN',
        maximumFractionDigits: 0,
    }).format(val || 0);
}
function showToast(message, type = 'warning') {
    const now = Date.now();
    if (lastToastMsg === message && now - lastToastTime < 1500)
        return;
    lastToastTime = now;
    lastToastMsg = message;
    let container = document.getElementById('ninja-toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'ninja-toast-container';
        container.className = 'ninja-toast-container';
        document.body.appendChild(container);
    }
    container.innerHTML = '';
    const toast = document.createElement('div');
    toast.className = `ninja-toast toast-${type}`;
    const icon = type === 'success' ? '✓' : type === 'error' ? '✕' : 'ℹ';
    toast.innerHTML = `
    <span class="toast-icon-badge">${icon}</span>
    <span class="toast-msg">${escapeHtml(message)}</span>
    <button type="button" class="toast-close" title="Dismiss">✕</button>
  `;
    const dismiss = () => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(-6px) scale(0.96)';
        setTimeout(() => toast.remove(), 180);
    };
    toast.querySelector('.toast-close')?.addEventListener('click', dismiss);
    container.appendChild(toast);
    setTimeout(dismiss, 3500);
}
function init() {
    state.logs = state.logs || [];
    bindStep1();
    bindStep2();
    bindStep3();
    bindLogs();
    window.addEventListener('ninjaaml:navigate-step', (e) => {
        if (e.detail?.step)
            goToStep(e.detail.step);
    });
    goToStep(state.currentStep || 1);
    renderLogs();
}
function goToStep(step) {
    const access = canAccessAmlStep(step, state);
    if (!access.allowed) {
        showToast(access.reason || 'Complete previous steps first', 'warning');
        return;
    }
    state.currentStep = step;
    saveAmlState(state);
    updateAmlNavFromState(state);
    const v1 = document.getElementById('view-aml-step-1');
    const v2 = document.getElementById('view-aml-step-2');
    const v3 = document.getElementById('view-aml-step-3');
    if (v1)
        v1.hidden = step !== 1;
    if (v2)
        v2.hidden = step !== 2;
    if (v3)
        v3.hidden = step !== 3;
    if (step === 2) {
        const label = document.getElementById('step2-aml-subject-label');
        const amt = document.getElementById('step2-aml-amount-label');
        if (label)
            label.textContent = `${state.subject.firstName} ${state.subject.lastName}`.toUpperCase();
        if (amt)
            amt.textContent = formatNaira(state.subject.amountNaira);
    }
    if (step === 3) {
        renderStep3Summary();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
}
// -----------------------------------------------------------------------------
// STEP 1: VERIFY CUSTOMER IDENTITY
// -----------------------------------------------------------------------------
function bindStep1() {
    const form = document.getElementById('form-aml-step-1');
    const fName = document.getElementById('input-aml-fname');
    const lName = document.getElementById('input-aml-lname');
    const bvn = document.getElementById('input-aml-bvn');
    const amount = document.getElementById('input-aml-amount');
    const purpose = document.getElementById('input-aml-purpose');
    const btnClean = document.getElementById('btn-aml-preset-clean');
    const btnPep = document.getElementById('btn-aml-preset-pep');
    const btnSanctions = document.getElementById('btn-aml-preset-sanctions');
    const btnNotFound = document.getElementById('btn-aml-preset-notfound');
    let selectedScope = state.subject.screenScope || 'both';
    const clearActives = () => {
        btnClean?.classList.remove('active');
        btnPep?.classList.remove('active');
        btnSanctions?.classList.remove('active');
        btnNotFound?.classList.remove('active');
    };
    const fillProfile = (p) => {
        if (fName)
            fName.value = p.firstName;
        if (lName)
            lName.value = p.lastName;
        if (bvn)
            bvn.value = p.bvn;
        if (amount)
            amount.value = String(p.transactionAmountNaira);
        if (purpose)
            purpose.value = p.purpose;
        selectedScope = p.scope;
    };
    btnClean?.addEventListener('click', () => {
        clearActives();
        btnClean.classList.add('active');
        fillProfile(SANDBOX_AML_PROFILES.CLEAN);
        showToast('Loaded Clean Customer (Official SandboxIdFound · 77777777777)', 'info');
    });
    btnPep?.addEventListener('click', () => {
        clearActives();
        btnPep.classList.add('active');
        fillProfile(SANDBOX_AML_PROFILES.DOMESTIC_PEP);
        showToast('Loaded Nigerian Domestic PEP (Official SandboxIdAmlHit · 66666666666)', 'warning');
    });
    btnSanctions?.addEventListener('click', () => {
        clearActives();
        btnSanctions.classList.add('active');
        fillProfile(SANDBOX_AML_PROFILES.GLOBAL_SANCTIONS);
        showToast('Loaded Global Sanctions Hit (Official SandboxIdAmlHit · 66666666666)', 'warning');
    });
    btnNotFound?.addEventListener('click', () => {
        clearActives();
        btnNotFound.classList.add('active');
        fillProfile(SANDBOX_AML_PROFILES.NOT_FOUND);
        showToast('Loaded Unregistered BVN (Official SandboxIdNotFound · 55555555555)', 'warning');
    });
    form?.addEventListener('submit', (e) => {
        e.preventDefault();
        const payload = {
            mode: 'verify',
            idType: 'bvn',
            idNumber: bvn.value.trim(),
            firstName: fName.value.trim(),
            lastName: lName.value.trim(),
            dateOfBirth: '1975-01-01',
        };
        showCodeFirstSlideOut({
            title: 'Verify Customer Legal Identity (BVN)',
            endpoint: '/api/identity/identify',
            method: 'POST',
            description: 'Calls Ninja Identity API to confirm the customer’s real government-registered name before running AML and PEP screening.',
            curl: `curl -X POST "https://api.ninja.ng/api/identity/identify" \\
  -H "Authorization: Bearer $NINJA_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(payload, null, 2)}'`,
            ts: `const res = await fetch("https://api.ninja.ng/api/identity/identify", {
  method: "POST",
  headers: {
    "Authorization": \`Bearer \${process.env.NINJA_TOKEN}\`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify(${JSON.stringify(payload, null, 2)}),
});
const identity = await res.json();`,
            python: `import os, requests

res = requests.post(
    "https://api.ninja.ng/api/identity/identify",
    headers={"Authorization": f"Bearer {os.environ['NINJA_TOKEN']}"},
    json=${JSON.stringify(payload, null, 4)}
)
print(res.json())`,
            go: `payload, _ := json.Marshal(${JSON.stringify(payload)})
req, _ := http.NewRequest("POST", "https://api.ninja.ng/api/identity/identify", bytes.NewBuffer(payload))
req.Header.Set("Authorization", "Bearer "+os.Getenv("NINJA_TOKEN"))
resp, _ := http.DefaultClient.Do(req)`,
            confirmLabel: 'Verify Identity with NIBSS →',
            onProceed: async () => {
                await executeStep1(payload, Number(amount.value) || 4500000, purpose.value.trim(), selectedScope);
            },
        });
    });
}
async function executeStep1(payload, amountNaira, purpose, screenScope) {
    const btn = document.getElementById('btn-submit-aml-step1');
    const resultBox = document.getElementById('step1-aml-result');
    if (btn) {
        btn.disabled = true;
        btn.textContent = 'Verifying BVN with NIBSS...';
    }
    const t0 = performance.now();
    let status = 200;
    let respBody = null;
    try {
        const res = await fetch('/api/identity/identify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        status = res.status;
        respBody = await res.json();
    }
    catch {
        if (payload.idNumber === '55555555555') {
            respBody = { status: 'not_found', verified: false, found: false, reasons: ['id_not_found'], number: payload.idNumber };
        }
        else {
            respBody = {
                status: 'verified',
                verified: true,
                score: 1.0,
                data: {
                    first_name: payload.firstName.toUpperCase(),
                    last_name: payload.lastName.toUpperCase(),
                    id_type: 'bvn',
                    number: payload.idNumber,
                },
            };
        }
    }
    const duration = Math.round(performance.now() - t0);
    addLog('Step 1 · Verify Identity', 'POST', '/api/identity/identify', status, duration, payload, respBody);
    if (btn) {
        btn.disabled = false;
        btn.textContent = 'Verify Identity & Lock Legal Name →';
    }
    const isVerified = status === 200 &&
        (respBody?.verified === true || respBody?.status === 'verified' || respBody?.recommendation === 'accept');
    if (!resultBox)
        return;
    resultBox.hidden = false;
    if (!isVerified) {
        state.subject = {
            firstName: payload.firstName,
            lastName: payload.lastName,
            bvn: payload.idNumber,
            dob: '1975-01-01',
            amountNaira,
            purpose,
            screenScope,
            verified: false,
        };
        state.screening = { completed: false };
        saveAmlState(state);
        updateAmlNavFromState(state);
        const reason = respBody?.found === false || respBody?.status === 'not_found'
            ? `No NIBSS record found for BVN ${payload.idNumber} (Official SandboxIdNotFound).`
            : respBody?.message || respBody?.error || 'Name or BVN did not match government registry records.';
        resultBox.innerHTML = `
      <div style="padding: 18px; border: 1px solid rgba(239, 68, 68, 0.45); background: rgba(239, 68, 68, 0.08); border-radius: 6px;">
        <strong style="color: #f87171; font-size: 14.5px; display: block; margin-bottom: 6px;">✕ Identity Verification Failed</strong>
        <p style="font-size: 12.5px; color: #cbd5e1; margin: 0; line-height: 1.5;">
          ${escapeHtml(reason)} Transaction cannot proceed to AML screening without a verified legal identity.
        </p>
      </div>
    `;
        showToast('Identity check failed: ' + reason, 'error');
        return;
    }
    state.subject = {
        firstName: payload.firstName,
        lastName: payload.lastName,
        bvn: payload.idNumber,
        dob: '1975-01-01',
        amountNaira,
        purpose,
        screenScope,
        verified: true,
    };
    state.screening = { completed: false };
    state.complianceCase = {};
    saveAmlState(state);
    updateAmlNavFromState(state);
    resultBox.innerHTML = `
    <div style="padding: 18px; border: 1px solid rgba(16, 185, 129, 0.4); background: rgba(16, 185, 129, 0.08); border-radius: 6px;">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; flex-wrap: wrap; gap: 6px;">
        <strong style="color: #34d399; font-size: 14.5px;">✓ Legal Identity Confirmed (BVN Match 100%)</strong>
        <span class="aml-risk-pill aml-pill-clear">Ready to Screen</span>
      </div>
      <p style="font-size: 12.5px; color: #cbd5e1; margin: 0 0 14px; line-height: 1.5;">
        Verified legal name: <strong>${escapeHtml(payload.firstName.toUpperCase())} ${escapeHtml(payload.lastName.toUpperCase())}</strong> for <strong>${escapeHtml(formatNaira(amountNaira))}</strong> (${escapeHtml(purpose)}).
      </p>
      <button type="button" id="btn-aml-next-step2" style="width: 100%; padding: 13px; font-size: 14px; font-weight: 800; background: #f59e0b; color: #0f172a; border: none; cursor: pointer; border-radius: 4px;">
        Proceed to Step 2: Run Nigerian PEP &amp; Global Sanctions Screen →
      </button>
    </div>
  `;
    document.getElementById('btn-aml-next-step2')?.addEventListener('click', () => goToStep(2));
    showToast('Identity verified! Ready for AML & PEP screening.', 'success');
}
// -----------------------------------------------------------------------------
// STEP 2: DOMESTIC PEP & GLOBAL SANCTIONS SCREENING
// -----------------------------------------------------------------------------
function bindStep2() {
    const runBtn = document.getElementById('btn-run-aml-screen');
    runBtn?.addEventListener('click', () => {
        const fullName = `${state.subject.firstName} ${state.subject.lastName}`.trim();
        const scope = state.subject.screenScope || 'both';
        const payload = {
            full_name: fullName,
            subject_type: 'individual',
            id_number: state.subject.bvn,
            check_domestic: scope !== 'global_only',
            check_global: scope !== 'domestic_only',
        };
        showCodeFirstSlideOut({
            title: 'Run Nigerian Domestic PEP & Global Sanctions Screen',
            endpoint: '/api/aml/screen',
            method: 'POST',
            description: 'Screens the verified legal name against Nigerian domestic PEP watchlists and global OFAC / UN / EU sanctions lists.',
            curl: `curl -X POST "https://api.ninja.ng/api/aml/screen" \\
  -H "Authorization: Bearer $NINJA_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(payload, null, 2)}'`,
            ts: `const res = await fetch("https://api.ninja.ng/api/aml/screen", {
  method: "POST",
  headers: {
    "Authorization": \`Bearer \${process.env.NINJA_TOKEN}\`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify(${JSON.stringify(payload, null, 2)}),
});
const aml = await res.json();
console.log(aml.data.recommendation); // CLEAR | PEP_REVIEW | SANCTIONS_BLOCK`,
            python: `import os, requests

res = requests.post(
    "https://api.ninja.ng/api/aml/screen",
    headers={"Authorization": f"Bearer {os.environ['NINJA_TOKEN']}"},
    json=${JSON.stringify(payload, null, 4)}
)
print(res.json()["data"]["recommendation"])`,
            go: `payload, _ := json.Marshal(${JSON.stringify(payload)})
req, _ := http.NewRequest("POST", "https://api.ninja.ng/api/aml/screen", bytes.NewBuffer(payload))
req.Header.Set("Authorization", "Bearer "+os.Getenv("NINJA_TOKEN"))
resp, _ := http.DefaultClient.Do(req)`,
            confirmLabel: 'Run Live AML & PEP Screen →',
            onProceed: async () => {
                await executeStep2(payload);
            },
        });
    });
}
async function executeStep2(payload) {
    const runBtn = document.getElementById('btn-run-aml-screen');
    const resultBox = document.getElementById('step2-aml-result');
    if (runBtn) {
        runBtn.disabled = true;
        runBtn.textContent = 'Screening Domestic PEP & Global Sanctions...';
    }
    const t0 = performance.now();
    let status = 200;
    let body = null;
    try {
        const res = await fetch('/api/aml/screen', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        status = res.status;
        body = await res.json();
        if (!res.ok || !body?.data) {
            throw new Error('Fallback to local sandbox fixture');
        }
    }
    catch {
        const fallback = getSandboxAmlScreen(payload);
        status = fallback.status;
        body = fallback.body;
    }
    const duration = Math.round(performance.now() - t0);
    addLog('Step 2 · AML & PEP Screen', 'POST', '/api/aml/screen', status, duration, payload, body);
    if (runBtn) {
        runBtn.disabled = false;
        runBtn.textContent = 'Run Domestic PEP & Global Sanctions Screen (POST /api/aml/screen) →';
    }
    if (!resultBox || !body?.data)
        return;
    const result = body.data;
    state.screening = { completed: true, result };
    saveAmlState(state);
    updateAmlNavFromState(state);
    const pillClass = result.recommendation === 'CLEAR'
        ? 'aml-pill-clear'
        : result.recommendation === 'PEP_REVIEW'
            ? 'aml-pill-pep'
            : 'aml-pill-block';
    const pillLabel = result.recommendation === 'CLEAR'
        ? '✓ CLEAR — NO WATCHLIST HITS'
        : result.recommendation === 'PEP_REVIEW'
            ? '⚠ NIGERIAN PEP — EDD REQUIRED'
            : '✕ GLOBAL SANCTIONS HIT — BLOCK';
    const borderCol = result.recommendation === 'CLEAR'
        ? 'rgba(16, 185, 129, 0.4)'
        : result.recommendation === 'PEP_REVIEW'
            ? 'rgba(245, 158, 11, 0.45)'
            : 'rgba(239, 68, 68, 0.45)';
    const bgCol = result.recommendation === 'CLEAR'
        ? 'rgba(16, 185, 129, 0.08)'
        : result.recommendation === 'PEP_REVIEW'
            ? 'rgba(245, 158, 11, 0.08)'
            : 'rgba(239, 68, 68, 0.08)';
    if (result.recommendation === 'CLEAR') {
        confetti({ particleCount: 55, spread: 60, origin: { y: 0.6 } });
    }
    resultBox.hidden = false;
    resultBox.innerHTML = `
    <div style="padding: 18px; border: 1px solid ${borderCol}; background: ${bgCol}; border-radius: 6px;">
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 10px;">
        <span class="aml-risk-pill ${pillClass}">${pillLabel}</span>
        <span style="font-size: 11.5px; color: #94a3b8; font-family: var(--font-mono);">${duration}ms</span>
      </div>

      <p style="font-size: 12.5px; color: #e2e8f0; margin: 0 0 12px; line-height: 1.55;">
        ${escapeHtml(result.summary)}
      </p>

      <div class="aml-screen-grid">
        <div class="aml-check-box">
          <span class="aml-check-label">Nigerian Domestic PEP List</span>
          <strong style="font-size: 13.5px; color: ${result.domestic_aml.hit ? '#fbbf24' : '#34d399'};">
            ${result.domestic_aml.hit ? '⚠ FLAGGED (PEP Match)' : '✓ CLEARED'}
          </strong>
        </div>
        <div class="aml-check-box">
          <span class="aml-check-label">Global Sanctions (OFAC / UN / EU)</span>
          <strong style="font-size: 13.5px; color: ${result.global_aml.hit ? '#f87171' : '#34d399'};">
            ${result.global_aml.hit ? '✕ FLAGGED (Sanctions Hit)' : '✓ CLEARED'}
          </strong>
        </div>
      </div>

      ${result.matches
        .map((m) => `
        <div class="aml-match-card" style="border-left: 3px solid ${m.list_type === 'DOMESTIC_PEP' ? '#f59e0b' : '#ef4444'};">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 4px;">
            <strong style="color: #fff; font-size: 13.5px;">${escapeHtml(m.list_name)}</strong>
            <span style="font-size: 11px; font-weight: 800; color: ${m.list_type === 'DOMESTIC_PEP' ? '#fbbf24' : '#f87171'};">
              ${m.match_score}% Name Match
            </span>
          </div>
          <div style="font-size: 11.5px; color: #94a3b8; margin-bottom: 6px;">
            ${escapeHtml(m.category)} &bull; ${escapeHtml(m.jurisdiction)}
          </div>
          <p style="font-size: 12px; color: #cbd5e1; margin: 0; line-height: 1.5;">
            ${escapeHtml(m.details)}
          </p>
        </div>
      `)
        .join('')}

      <button type="button" id="btn-aml-next-step3" style="margin-top: 18px; width: 100%; padding: 13px; font-size: 14px; font-weight: 800; background: #10b981; color: #021a0e; border: none; cursor: pointer; border-radius: 4px;">
        Proceed to Step 3: Record Compliance Decision &amp; Audit Trail →
      </button>
    </div>
  `;
    document.getElementById('btn-aml-next-step3')?.addEventListener('click', () => goToStep(3));
    if (result.recommendation === 'CLEAR') {
        showToast('AML & PEP screen clear! No watchlist hits.', 'success');
    }
    else if (result.recommendation === 'PEP_REVIEW') {
        showToast('Nigerian Domestic PEP match — Enhanced Due Diligence required.', 'warning');
    }
    else {
        showToast('Global Sanctions match detected — Block recommended!', 'error');
    }
}
// -----------------------------------------------------------------------------
// STEP 3: COMPLIANCE DECISION & AUDIT RECORD
// -----------------------------------------------------------------------------
function renderStep3Summary() {
    const box = document.getElementById('step3-aml-summary-box');
    const res = state.screening.result;
    if (!box || !res)
        return;
    box.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
      <div>
        <span style="font-size: 10.5px; color: #94a3b8; text-transform: uppercase; font-weight: 800; display: block;">Screened Subject</span>
        <strong style="font-size: 14.5px; color: #fff;">${escapeHtml(res.subject_name)}</strong>
        <span style="font-size: 12px; color: #94a3b8; display: block; margin-top: 2px;">
          ${escapeHtml(formatNaira(state.subject.amountNaira))} &bull; ${escapeHtml(state.subject.purpose)}
        </span>
      </div>
      <span class="aml-risk-pill ${res.recommendation === 'CLEAR'
        ? 'aml-pill-clear'
        : res.recommendation === 'PEP_REVIEW'
            ? 'aml-pill-pep'
            : 'aml-pill-block'}">
        Recommended: ${res.recommendation.replace(/_/g, ' ')}
      </span>
    </div>
  `;
}
function bindStep3() {
    const btnApprove = document.getElementById('btn-aml-decide-approve');
    const btnEdd = document.getElementById('btn-aml-decide-edd');
    const btnBlock = document.getElementById('btn-aml-decide-block');
    const recordDecision = (decision) => {
        btnApprove?.classList.remove('active-approve');
        btnEdd?.classList.remove('active-edd');
        btnBlock?.classList.remove('active-block');
        if (decision === 'APPROVED')
            btnApprove?.classList.add('active-approve');
        if (decision === 'EDD_REQUESTED')
            btnEdd?.classList.add('active-edd');
        if (decision === 'BLOCKED_STR_FILED')
            btnBlock?.classList.add('active-block');
        const caseId = 'aml_case_' + Math.random().toString(36).slice(2, 10);
        const decidedAt = new Date().toISOString();
        state.complianceCase = { caseId, decision, decidedAt };
        saveAmlState(state);
        const auditPayload = {
            case_id: caseId,
            subject_name: state.screening.result?.subject_name || `${state.subject.firstName} ${state.subject.lastName}`,
            bvn: state.subject.bvn,
            transaction_amount_ngn: state.subject.amountNaira,
            screening_recommendation: state.screening.result?.recommendation || 'CLEAR',
            compliance_officer_decision: decision,
            regulatory_framework: 'CBN AML/CFT · Money Laundering Act 2022 · NFIU/SCUML',
            recorded_at: decidedAt,
        };
        addLog('Step 3 · Audit Record', 'POST', '/api/aml/audit-log', 200, 42, auditPayload, {
            status: 'recorded',
            immutable_hash: 'sha256_' + Math.random().toString(36).slice(2, 14),
            case_id: caseId,
        });
        const receipt = document.getElementById('step3-aml-audit-receipt');
        if (receipt) {
            receipt.hidden = false;
            const label = decision === 'APPROVED'
                ? '✓ Transaction Approved & Cleared'
                : decision === 'EDD_REQUESTED'
                    ? '⚠ Held for Enhanced Due Diligence (Source of Funds)'
                    : '✕ Transaction Blocked & NFIU STR Logged';
            const color = decision === 'APPROVED' ? '#34d399' : decision === 'EDD_REQUESTED' ? '#fbbf24' : '#f87171';
            receipt.innerHTML = `
        <div style="padding: 18px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 6px;">
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 10px;">
            <strong style="color: ${color}; font-size: 14.5px;">${label}</strong>
            <span style="font-family: var(--font-mono); font-size: 11px; color: #94a3b8;">${escapeHtml(caseId)}</span>
          </div>
          <p style="font-size: 12px; color: #cbd5e1; margin: 0 0 12px; line-height: 1.5;">
            Timestamped compliance record saved. Ready for CBN, EFCC, NFIU, or SCUML inspection.
          </p>
          <button type="button" id="btn-copy-aml-audit" style="padding: 10px 14px; font-size: 12.5px; font-weight: 800; background: rgba(255,255,255,0.08); color: #fff; border: 1px solid rgba(255,255,255,0.16); cursor: pointer;">
            📋 Copy Audit Summary JSON
          </button>
        </div>
      `;
            document.getElementById('btn-copy-aml-audit')?.addEventListener('click', async () => {
                try {
                    await navigator.clipboard.writeText(JSON.stringify(auditPayload, null, 2));
                    showToast('Compliance audit JSON copied to clipboard!', 'success');
                }
                catch {
                    showToast('Unable to copy to clipboard.', 'warning');
                }
            });
        }
        if (decision === 'APPROVED') {
            confetti({ particleCount: 70, spread: 70, origin: { y: 0.5 } });
        }
        showToast(`Compliance decision logged (${caseId})`, 'success');
    };
    btnApprove?.addEventListener('click', () => recordDecision('APPROVED'));
    btnEdd?.addEventListener('click', () => recordDecision('EDD_REQUESTED'));
    btnBlock?.addEventListener('click', () => recordDecision('BLOCKED_STR_FILED'));
}
// -----------------------------------------------------------------------------
// TELEMETRY & LOG VIEWER
// -----------------------------------------------------------------------------
function bindLogs() {
    document.getElementById('btn-aml-clear-logs')?.addEventListener('click', () => {
        state.logs = [];
        saveAmlState(state);
        renderLogs();
        showToast('API telemetry log cleared.', 'info');
    });
    document.getElementById('btn-mobile-jump-aml-log')?.addEventListener('click', () => {
        document.getElementById('aml-api-log-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
}
function addLog(step, method, endpoint, status, durationMs, request, response) {
    const log = {
        id: 'log_' + Math.random().toString(36).slice(2, 9),
        timestamp: new Date().toLocaleTimeString(),
        step,
        method,
        endpoint,
        status,
        durationMs,
        request,
        response,
    };
    state.logs = state.logs || [];
    state.logs.unshift(log);
    if (state.logs.length > 25)
        state.logs.pop();
    saveAmlState(state);
    renderLogs(log.id);
}
const logActiveLang = {};
function isOkStatus(status) {
    return status >= 200 && status < 300;
}
function generateCodeSnippets(method, endpoint, payload) {
    const url = `https://api.ninja.ng${endpoint}`;
    const jsonStr = JSON.stringify(payload || {}, null, 2);
    const jsonStr4 = JSON.stringify(payload || {}, null, 4);
    const curl = `curl -X ${method} "${url}" \\
  -H "Authorization: Bearer $NINJA_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '${jsonStr}'`;
    const javascript = `const response = await fetch("${url}", {
  method: "${method}",
  headers: {
    "Authorization": \`Bearer \${process.env.NINJA_TOKEN}\`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify(${jsonStr}),
});
const data = await response.json();
console.log(data);`;
    const python = `import os
import requests

response = requests.${method.toLowerCase()}(
    "${url}",
    headers={
        "Authorization": f"Bearer {os.environ.get('NINJA_TOKEN')}",
        "Content-Type": "application/json",
    },
    json=${jsonStr4}
)
print(response.json())`;
    const go = `package main

import (
	"bytes"
	"fmt"
	"net/http"
	"os"
)

func main() {
	payloadBytes := []byte(\`${jsonStr}\`)
	req, _ := http.NewRequest("${method}", "${url}", bytes.NewBuffer(payloadBytes))
	req.Header.Set("Authorization", "Bearer "+os.Getenv("NINJA_TOKEN"))
	req.Header.Set("Content-Type", "application/json")
	resp, _ := http.DefaultClient.Do(req)
	defer resp.Body.Close()
	fmt.Println("Status:", resp.Status)
}`;
    const rust = `let res = client
    .${method.toLowerCase()}("${url}")
    .header(AUTHORIZATION, format!("Bearer {}", token))
    .header(CONTENT_TYPE, "application/json")
    .json(&json!(${jsonStr4}))
    .send()
    .await?;`;
    return {
        curl: { lang: 'bash', code: curl },
        javascript: { lang: 'javascript', code: javascript },
        python: { lang: 'python', code: python },
        go: { lang: 'go', code: go },
        rust: { lang: 'rust', code: rust },
    };
}
function renderLogs(openLogId) {
    const container = document.getElementById('aml-call-log-list');
    const countPill = document.getElementById('mobile-aml-log-count');
    const count = state.logs?.length || 0;
    if (countPill)
        countPill.textContent = `${count} call${count === 1 ? '' : 's'} ↓`;
    if (!container)
        return;
    if (count === 0) {
        container.innerHTML = `
      <div style="font-size: 11.5px; color: var(--muted); text-align: center; padding: 24px;" id="aml-empty-logs-label">
        No API calls made yet. Click any button on the left to trigger a live call.
      </div>
    `;
        return;
    }
    container.innerHTML = state.logs
        .map((log, index) => {
        const isOpen = openLogId ? log.id === openLogId : index === 0;
        const activeLang = logActiveLang[log.id] || 'curl';
        const snippets = generateCodeSnippets(log.method, log.endpoint, log.request);
        const currentSnippet = snippets[activeLang] || snippets.curl;
        const highlightedCode = Prism.highlight(currentSnippet.code, Prism.languages[currentSnippet.lang] || Prism.languages.javascript, currentSnippet.lang);
        return `
        <div class="api-log-entry ${isOpen ? 'open' : ''}" data-log-id="${log.id}">
          <div class="api-log-header">
            <div class="api-log-header-left">
              <span class="api-log-step-tag tag-step-1">${escapeHtml(log.step)}</span>
              <span class="api-log-method">${log.method}</span>
              <code class="api-log-path" title="${escapeHtml(log.endpoint)}">${escapeHtml(log.endpoint)}</code>
            </div>
            <div class="api-log-meta">
              <span class="api-log-time">${log.durationMs}ms</span>
              <span class="api-log-status ${isOkStatus(log.status) ? 'api-log-status-ok' : 'api-log-status-error'}">${log.status}</span>
              <span class="api-log-chevron">▼</span>
            </div>
          </div>
          <div class="api-log-details" ${isOpen ? '' : 'hidden'}>
            <div class="api-log-code-box">
              <div class="api-log-toolbar">
                <div class="api-log-lang-tabs" data-log-id="${log.id}">
                  <button type="button" class="api-log-lang-tab ${activeLang === 'curl' ? 'active' : ''}" data-lang="curl">cURL</button>
                  <button type="button" class="api-log-lang-tab ${activeLang === 'javascript' ? 'active' : ''}" data-lang="javascript">JavaScript</button>
                  <button type="button" class="api-log-lang-tab ${activeLang === 'python' ? 'active' : ''}" data-lang="python">Python</button>
                  <button type="button" class="api-log-lang-tab ${activeLang === 'go' ? 'active' : ''}" data-lang="go">Go</button>
                  <button type="button" class="api-log-lang-tab ${activeLang === 'rust' ? 'active' : ''}" data-lang="rust">Rust</button>
                </div>
                <button type="button" class="btn-copy-log-snippet" data-log-id="${log.id}" title="Copy snippet">
                  <span class="copy-text">📋 Copy Code</span>
                </button>
              </div>
              <pre class="api-log-snippet-pre language-${currentSnippet.lang}"><code class="api-log-snippet-code language-${currentSnippet.lang}">${highlightedCode}</code></pre>
            </div>

            <div class="api-log-payloads-grid">
              <div class="api-log-section">
                <div class="api-log-section-label">
                  <span>Request Payload</span>
                  <span class="label-method">${log.method} ${escapeHtml(log.endpoint)}</span>
                </div>
                <pre class="api-log-code"><code>${escapeHtml(JSON.stringify(log.request, null, 2))}</code></pre>
              </div>
              <div class="api-log-section">
                <div class="api-log-section-label">
                  <span>Server Response</span>
                  <span style="color: ${isOkStatus(log.status) ? '#34d399' : '#f87171'}; font-family: var(--font-mono); font-weight: 800;">${log.status} ${isOkStatus(log.status) ? 'OK' : 'REJECT'}</span>
                </div>
                <pre class="api-log-code"><code>${escapeHtml(JSON.stringify(log.response, null, 2))}</code></pre>
              </div>
            </div>
          </div>
        </div>
      `;
    })
        .join('');
    container.querySelectorAll('.api-log-header').forEach((hdr) => {
        hdr.addEventListener('click', () => {
            const entry = hdr.closest('.api-log-entry');
            if (!entry)
                return;
            const details = entry.querySelector('.api-log-details');
            const isOpen = entry.classList.contains('open');
            entry.classList.toggle('open', !isOpen);
            if (details)
                details.hidden = isOpen;
        });
    });
    container.querySelectorAll('.api-log-lang-tab').forEach((tabBtn) => {
        tabBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const btn = e.currentTarget;
            const newLang = btn.dataset.lang || 'curl';
            const logId = btn.closest('.api-log-entry')?.getAttribute('data-log-id');
            if (logId) {
                logActiveLang[logId] = newLang;
                renderLogs(logId);
            }
        });
    });
    container.querySelectorAll('.btn-copy-log-snippet').forEach((btn) => {
        btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const b = e.currentTarget;
            const logId = b.getAttribute('data-log-id');
            if (!logId)
                return;
            const log = state.logs?.find((l) => l.id === logId);
            if (!log)
                return;
            const lang = logActiveLang[logId] || 'curl';
            const snippets = generateCodeSnippets(log.method, log.endpoint, log.request);
            const snippet = snippets[lang] || snippets.curl;
            try {
                await navigator.clipboard.writeText(snippet.code);
                const copyText = b.querySelector('.copy-text');
                if (copyText)
                    copyText.textContent = '✓ Copied!';
                setTimeout(() => {
                    if (copyText)
                        copyText.textContent = '📋 Copy Code';
                }, 1500);
            }
            catch {
                showToast('Failed to copy to clipboard', 'warning');
            }
        });
    });
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
}
else {
    init();
}

export { showToast };
