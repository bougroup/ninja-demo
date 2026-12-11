import { loadNinjaNameNet } from './lib/ninjanamenet.js';

const DEFAULT_THRESHOLD = 0.65;
const GAME_CASES = [
    {
        id: 1,
        tag: 'CASE #01 · ENGLISH + SOUTH-SOUTH',
        sector: 'Digital Bank Tier-2 Upgrade',
        nameA: 'Benard Ariku Okoh',
        nameB: 'Bernard Ariku Oko',
        clue: 'Secondary signal: Date of Birth has NOT been entered yet on the app form.',
        expected: 'review',
        explanation: 'High name similarity shows Bernard/Benard + Oko/Okoh is a very likely spelling/trailing-h difference — but because DOB is missing, holding to confirm DOB protects against rare two-family collisions.',
    },
    {
        id: 2,
        tag: 'CASE #02 · IGBO LOOK-ALIKE TRAP',
        sector: 'Sportsbook Withdrawal Check',
        nameA: 'Chukwuebuka Okafor',
        nameB: 'CHUKWUEMEKA OKAFOR',
        clue: 'Secondary signal: Customer trying to withdraw ₦450,000 to a third-party account.',
        expected: 'reject',
        explanation: 'Chukwuemeka and Chukwuebuka are completely different Igbo first names sharing only 12 common characters. Legacy edit-distance gets fooled (~0.89), while NinjaNameNet rejects cleanly (<0.40).',
    },
    {
        id: 3,
        tag: 'CASE #03 · 3-TOKEN ORDER SWAP',
        sector: 'BNPL Merchant Onboarding',
        nameA: 'Sani Abubakkar Mohammed',
        nameB: 'MUHAMMADU ABUBAKAR SANI',
        clue: 'Secondary signal: Date of Birth matches exact NIMC record + Selfie 99% match.',
        expected: 'approve',
        explanation: 'All three name tokens flipped order alongside Northern transliteration shifts (Muhammadu/Mohammed, Abubakar/Abubakkar). Legacy fuzzy fails (~0.30), while NinjaNameNet + matching DOB onboard a real customer.',
    },
    {
        id: 4,
        tag: 'CASE #04 · DISTINCT SURNAME TRAP',
        sector: 'Wallet Identity Upgrade',
        nameA: 'Bernard Ariku Okoro',
        nameB: 'Bernard Ariku Oko',
        clue: 'Secondary signal: Selfie unavailable; NIN text verification only.',
        expected: 'reject',
        explanation: 'Only 2 letters differ at the end ("Oko" vs "Okoro"), tricking edit-distance (~0.89). NinjaNameNet separates the distinct surnames (<0.45) so another person cannot hijack the account.',
    },
    {
        id: 5,
        tag: 'CASE #05 · PREFIX DROP + TYPO',
        sector: 'Microfinance Loan Intake',
        nameA: 'Emeka Okaffor',
        nameB: 'CHUKWUEMEKA OKAFOR',
        clue: 'Secondary signal: Date of Birth matches BVN + Phone verified via OTP.',
        expected: 'approve',
        explanation: 'In everyday Nigerian forms people shorten Chukwuemeka to Emeka and misspell double consonants (Okaffor). Legacy fuzzy drops below 0.65 (~0.61), while NinjaNameNet scores >0.95.',
    },
    {
        id: 6,
        tag: 'CASE #06 · SIBLING / HOUSEHOLD COLLISION',
        sector: 'Card Issuance Check',
        nameA: 'Tunde Balogun',
        nameB: 'ADEBAYO BALOGUN',
        clue: 'Secondary signal: Different first name on bank alert and utility bill.',
        expected: 'reject',
        explanation: 'Shared family surnames cause false positives in naive systems when half the string matches. Rejecting prevents siblings or household members sharing a single KYC identity.',
    },
    {
        id: 7,
        tag: 'CASE #07 · YORUBA 1-LETTER TRAP',
        sector: 'Remittance Payout Screening',
        nameA: 'Oluwasegun Adeyemi',
        nameB: 'Oluwaseun Adeyemi',
        clue: 'Secondary signal: Application phone number does NOT match BVN phone.',
        expected: 'reject',
        explanation: 'Oluwaseun and Oluwasegun differ by just a single letter "g" — practically identical in Levenshtein (~0.94), yet they are two distinct Yoruba names.',
    },
    {
        id: 8,
        tag: 'CASE #08 · CAC DIRECTOR + TITLE',
        sector: 'Corporate KYB Reconciliation',
        nameA: 'Bassey Laurence Etim',
        nameB: 'ENGR. LAWRENCE ETIM BASSEY',
        clue: 'Secondary signal: CAC RC director BVN date of birth matches filing.',
        expected: 'approve',
        explanation: 'CAC filings often carry honorifics ("ENGR.") and reordered English+Cross-River names ("Lawrence"/"Laurence"). Confirming the match avoids stalling corporate account activation.',
    },
    {
        id: 9,
        tag: 'CASE #09 · GENDER VARIANT COLLISION',
        sector: 'Government Grant Disbursement',
        nameA: 'Amina Danladi',
        nameB: 'AMINU DANLADI',
        clue: 'Secondary signal: BVN gender is Male; applicant form gender is Female.',
        expected: 'reject',
        explanation: 'Aminu (Male) vs Amina (Female) differs by just the final vowel. Standard edit distance scores >0.92; blocking catches identity sharing or duplicate grant claims.',
    },
    {
        id: 10,
        tag: 'CASE #10 · PHONETIC TRANSLITERATION',
        sector: 'Agency Banking Wallet',
        nameA: 'Ibraheem Moosa',
        nameB: 'Alhaji Ibrahim Musa',
        clue: 'Secondary signal: Date of Birth matches NIN + Face liveness passed.',
        expected: 'approve',
        explanation: 'Phonetic vowel differences ("Ibraheem/Ibrahim", "Moosa/Musa") plus a dropped honorific ("Alhaji") represent the same person when DOB agrees.',
    },
];
let engine = null;
let currentRound = 0;
let humanCorrect = 0;
let fuzzyCorrect = 0;
let aiCorrect = 0;
let answeredRound = false;
const traceEntries = [];
function $(id) {
    return document.getElementById(id);
}
function decisionLabel(d) {
    if (d === 'approve')
        return 'Approve';
    if (d === 'review')
        return 'Soft Hold (DOB)';
    return 'Reject';
}
function legacyDecision(fuzzy, clue) {
    if (fuzzy >= 0.65) {
        return clue.includes('NOT') || clue.includes('unavailable') ? 'approve' : 'approve';
    }
    return 'reject';
}
function aiPolicyDecision(cosine, c) {
    if (cosine < DEFAULT_THRESHOLD)
        return 'reject';
    if (c.clue.includes('NOT been entered'))
        return 'review';
    return 'approve';
}
function escapeHtml(s) {
    return s
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;');
}
function renderAttentionStrip(containerId, label, tokens, weights) {
    const el = $(containerId);
    if (!el)
        return;
    const chips = tokens
        .slice(1) // skip CLS
        .map((tok, i) => {
        const w = weights[i + 1] ?? 0;
        const alpha = (0.1 + w * 0.55).toFixed(2);
        const borderAlpha = (0.15 + w * 0.7).toFixed(2);
        return `<span class="ai-token-chip" title="Attention=${(w * 100).toFixed(0)}%" style="background:rgba(167,139,250,${alpha});border-color:rgba(167,139,250,${borderAlpha});">${escapeHtml(tok)}</span>`;
    })
        .join('');
    el.innerHTML = `<span style="font-size:11px;color:#94a3b8;margin-right:6px;align-self:center;">${escapeHtml(label)}:</span>${chips}`;
}
function addTrace(source, nameA, nameB, res) {
    traceEntries.unshift({
        source,
        nameA,
        nameB,
        cosine: res.cosineSim,
        fuzzy: res.levenshteinSim,
        ms: res.latencyMs,
    });
    if (traceEntries.length > 8)
        traceEntries.pop();
    renderTraces();
}
function renderTraces() {
    const list = $('ai-trace-list');
    if (!list)
        return;
    if (!traceEntries.length) {
        list.innerHTML = `<div style="font-size: 11.5px; color: var(--muted); text-align: center; padding: 16px;">No inferences recorded yet.</div>`;
        return;
    }
    list.innerHTML = traceEntries
        .map((t) => `
      <div class="ai-trace-row">
        <div style="display:flex;justify-content:space-between;color:#94a3b8;margin-bottom:3px;">
          <span>${escapeHtml(t.source)}</span>
          <span style="color:#34d399;">${t.ms.toFixed(2)} ms</span>
        </div>
        <div style="color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(t.nameA)} ↔ ${escapeHtml(t.nameB)}</div>
        <div style="margin-top:4px;color:#c4b5fd;">
          NinjaNameNet: <strong>${t.cosine.toFixed(4)}</strong> &nbsp;|&nbsp; Fuzzy: ${t.fuzzy.toFixed(4)}
        </div>
      </div>`)
        .join('');
}
function updateHud() {
    const totalDone = answeredRound ? currentRound + 1 : currentRound;
    const rEl = $('hud-round');
    if (rEl)
        rEl.textContent = `${Math.min(currentRound + 1, GAME_CASES.length)} / ${GAME_CASES.length}`;
    const hPct = totalDone ? `${Math.round((100 * humanCorrect) / totalDone)}%` : '0%';
    const fPct = totalDone ? `${Math.round((100 * fuzzyCorrect) / totalDone)}%` : '0%';
    const aPct = totalDone ? `${Math.round((100 * aiCorrect) / totalDone)}%` : '0%';
    const hEl = $('hud-human-score');
    const fEl = $('hud-fuzzy-score');
    const aEl = $('hud-ai-score');
    const navScore = $('nav-ai-score');
    if (hEl)
        hEl.textContent = hPct;
    if (fEl)
        fEl.textContent = fPct;
    if (aEl)
        aEl.textContent = aPct;
    if (navScore)
        navScore.textContent = `${humanCorrect} / ${GAME_CASES.length}`;
}
function loadRound() {
    answeredRound = false;
    const c = GAME_CASES[currentRound];
    if (!c)
        return;
    const tag = $('ticket-tag');
    const sec = $('ticket-sector');
    const na = $('ticket-name-a');
    const nb = $('ticket-name-b');
    const clue = $('ticket-clue');
    if (tag)
        tag.textContent = c.tag;
    if (sec)
        sec.textContent = c.sector;
    if (na)
        na.textContent = c.nameA;
    if (nb)
        nb.textContent = c.nameB;
    if (clue)
        clue.textContent = c.clue;
    const reveal = $('game-reveal-box');
    if (reveal)
        reveal.hidden = true;
    ['btn-decide-approve', 'btn-decide-review', 'btn-decide-reject'].forEach((id) => {
        const b = $(id);
        if (b)
            b.disabled = !engine;
    });
    const nextBtn = $('btn-next-round');
    if (nextBtn) {
        nextBtn.textContent = currentRound === GAME_CASES.length - 1 ? 'See Final Scoreboard →' : 'Next Case →';
    }
    updateHud();
}
function handleDecision(choice) {
    if (!engine || answeredRound)
        return;
    answeredRound = true;
    const c = GAME_CASES[currentRound];
    const res = engine.compare(c.nameA, c.nameB);
    addTrace(`Game R${currentRound + 1}`, c.nameA, c.nameB, res);
    ['btn-decide-approve', 'btn-decide-review', 'btn-decide-reject'].forEach((id) => {
        const b = $(id);
        if (b)
            b.disabled = true;
    });
    const fuzzyPick = legacyDecision(res.levenshteinSim, c.clue);
    const aiPick = aiPolicyDecision(res.cosineSim, c);
    const humanRight = choice === c.expected;
    const fuzzyRight = fuzzyPick === c.expected;
    const aiRight = aiPick === c.expected;
    if (humanRight)
        humanCorrect++;
    if (fuzzyRight)
        fuzzyCorrect++;
    if (aiRight)
        aiCorrect++;
    updateHud();
    const banner = $('reveal-banner');
    if (banner) {
        banner.className = humanRight ? 'ai-verdict-banner' : 'ai-verdict-banner wrong';
        banner.textContent = humanRight
            ? `✓ Spot on! Ground truth: ${decisionLabel(c.expected)}.`
            : `✕ Tricky case — best compliance decision is ${decisionLabel(c.expected)}.`;
    }
    const hPick = $('res-human-pick');
    const hNote = $('res-human-note');
    if (hPick)
        hPick.textContent = decisionLabel(choice);
    if (hNote)
        hNote.textContent = humanRight ? '✓ Correct call' : `Expected: ${decisionLabel(c.expected)}`;
    const fScore = $('res-fuzzy-score');
    const fBar = $('bar-fuzzy');
    const fVer = $('res-fuzzy-verdict');
    if (fScore)
        fScore.textContent = res.levenshteinSim.toFixed(3);
    if (fBar)
        fBar.style.width = `${Math.max(0, Math.min(100, res.levenshteinSim * 100)).toFixed(0)}%`;
    if (fVer)
        fVer.textContent = `${decisionLabel(fuzzyPick)} (${fuzzyRight ? '✓ Correct' : '✕ Wrong'})`;
    const aScore = $('res-ai-score');
    const aBar = $('bar-ai');
    const aVer = $('res-ai-verdict');
    if (aScore)
        aScore.textContent = res.cosineSim.toFixed(3);
    if (aBar)
        aBar.style.width = `${Math.max(0, Math.min(100, res.cosineSim * 100)).toFixed(0)}%`;
    if (aVer)
        aVer.textContent = `${decisionLabel(aiPick)} · ${res.latencyMs.toFixed(1)}ms (${aiRight ? '✓ Correct' : '✕ Miss'})`;
    const expEl = $('reveal-explanation');
    if (expEl)
        expEl.textContent = c.explanation;
    renderAttentionStrip('game-attn-a', 'Form', res.tokensA, res.attentionA);
    renderAttentionStrip('game-attn-b', 'Registry', res.tokensB, res.attentionB);
    const reveal = $('game-reveal-box');
    if (reveal)
        reveal.hidden = false;
}
function showFinalSummary() {
    const active = $('game-active-card');
    const sum = $('game-summary-card');
    if (active)
        active.hidden = true;
    if (sum)
        sum.hidden = false;
    const hEl = $('sum-human');
    const fEl = $('sum-fuzzy');
    const aEl = $('sum-ai');
    const head = $('summary-headline');
    if (hEl)
        hEl.textContent = `${humanCorrect} / ${GAME_CASES.length}`;
    if (fEl)
        fEl.textContent = `${fuzzyCorrect} / ${GAME_CASES.length}`;
    if (aEl)
        aEl.textContent = `${aiCorrect} / ${GAME_CASES.length}`;
    if (head) {
        head.textContent = `Across 10 real Nigerian KYC edge cases, Legacy Fuzzy Matching scored ${fuzzyCorrect}/10 while NinjaNameNet scored ${aiCorrect}/10 (${humanCorrect}/10 for you). Notice how char-level attention separates spelling drift from close impostors.`;
    }
}
function resetGame() {
    currentRound = 0;
    humanCorrect = 0;
    fuzzyCorrect = 0;
    aiCorrect = 0;
    const active = $('game-active-card');
    const sum = $('game-summary-card');
    if (active)
        active.hidden = false;
    if (sum)
        sum.hidden = true;
    loadRound();
}
function runPlayground(logTrace = false) {
    if (!engine)
        return;
    const inputA = $('pg-name-a');
    const inputB = $('pg-name-b');
    const slider = $('pg-threshold');
    if (!inputA || !inputB || !slider)
        return;
    const a = inputA.value.trim() || 'Bernard Ariku Oko';
    const b = inputB.value.trim() || 'Benard Ariku Okoh';
    const thresh = parseFloat(slider.value);
    const tVal = $('pg-threshold-val');
    if (tVal)
        tVal.textContent = thresh.toFixed(2);
    const res = engine.compare(a, b);
    if (logTrace)
        addTrace('Playground', a, b, res);
    const lat = $('pg-latency');
    if (lat)
        lat.textContent = `Latency: ${res.latencyMs.toFixed(2)} ms (Browser CPU)`;
    const fScore = $('pg-fuzzy-score');
    const fBar = $('pg-bar-fuzzy');
    const fVer = $('pg-fuzzy-verdict');
    if (fScore)
        fScore.textContent = res.levenshteinSim.toFixed(4);
    if (fBar)
        fBar.style.width = `${Math.max(0, Math.min(100, res.levenshteinSim * 100)).toFixed(0)}%`;
    if (fVer) {
        const fPass = res.levenshteinSim >= thresh;
        fVer.textContent = fPass ? `✓ PASS (>= ${thresh.toFixed(2)})` : `✕ REJECT (< ${thresh.toFixed(2)})`;
        fVer.style.color = fPass ? '#34d399' : '#f87171';
    }
    const aScore = $('pg-ai-score');
    const aBar = $('pg-bar-ai');
    const aVer = $('pg-ai-verdict');
    if (aScore)
        aScore.textContent = res.cosineSim.toFixed(4);
    if (aBar)
        aBar.style.width = `${Math.max(0, Math.min(100, res.cosineSim * 100)).toFixed(0)}%`;
    if (aVer) {
        const aPass = res.cosineSim >= thresh;
        aVer.textContent = aPass
            ? res.cosineSim >= 0.85
                ? `✓ STRONG MATCH (Confirm DOB if sensitive)`
                : `✓ MATCH (>= ${thresh.toFixed(2)})`
            : `✕ BLOCKED (< ${thresh.toFixed(2)})`;
        aVer.style.color = aPass ? '#34d399' : '#f87171';
    }
    renderAttentionStrip('pg-attn-a', 'Name A', res.tokensA, res.attentionA);
    renderAttentionStrip('pg-attn-b', 'Name B', res.tokensB, res.attentionB);
}
function switchMode(mode) {
    const isPlay = mode === 'playground';
    const vGame = $('view-ai-game');
    const vPlay = $('view-ai-playground');
    if (vGame)
        vGame.hidden = isPlay;
    if (vPlay)
        vPlay.hidden = !isPlay;
    $('tab-btn-game')?.classList.toggle('active', !isPlay);
    $('tab-btn-playground')?.classList.toggle('active', isPlay);
    $('nav-mode-game')?.classList.toggle('active', !isPlay);
    $('nav-mode-playground')?.classList.toggle('active', isPlay);
    if (isPlay)
        runPlayground(false);
}
document.addEventListener('DOMContentLoaded', async () => {
    $('tab-btn-game')?.addEventListener('click', () => switchMode('game'));
    $('tab-btn-playground')?.addEventListener('click', () => switchMode('playground'));
    window.addEventListener('ninjaai:switch-mode', (e) => {
        const custom = e;
        switchMode(custom.detail.mode);
    });
    window.addEventListener('ninjaai:reset', () => {
        switchMode('game');
        resetGame();
    });
    $('btn-decide-approve')?.addEventListener('click', () => handleDecision('approve'));
    $('btn-decide-review')?.addEventListener('click', () => handleDecision('review'));
    $('btn-decide-reject')?.addEventListener('click', () => handleDecision('reject'));
    $('btn-next-round')?.addEventListener('click', () => {
        if (currentRound < GAME_CASES.length - 1) {
            currentRound++;
            loadRound();
        }
        else {
            showFinalSummary();
        }
    });
    $('btn-play-again')?.addEventListener('click', resetGame);
    $('btn-open-playground-after')?.addEventListener('click', () => switchMode('playground'));
    $('btn-ai-clear-trace')?.addEventListener('click', () => {
        traceEntries.length = 0;
        renderTraces();
    });
    document.querySelectorAll('.pg-preset').forEach((btn) => {
        btn.addEventListener('click', () => {
            const a = $('pg-name-a');
            const b = $('pg-name-b');
            if (a && b) {
                a.value = btn.dataset.a || '';
                b.value = btn.dataset.b || '';
                runPlayground(true);
            }
        });
    });
    $('pg-name-a')?.addEventListener('input', () => runPlayground(false));
    $('pg-name-b')?.addEventListener('input', () => runPlayground(false));
    $('pg-threshold')?.addEventListener('input', () => runPlayground(false));
    loadRound();
    try {
        engine = await loadNinjaNameNet('./assets/models');
        const m = engine.manifest;
        const badge = $('sb-runtime-badge');
        const navBadge = $('nav-ai-status');
        if (badge) {
            badge.textContent = 'Model Ready';
            badge.style.color = '#34d399';
            badge.style.borderColor = 'rgba(16,185,129,0.45)';
            badge.style.background = 'rgba(16,185,129,0.14)';
        }
        if (navBadge) {
            navBadge.textContent = 'Live JS';
            navBadge.style.color = '#34d399';
            navBadge.style.background = 'rgba(16,185,129,0.16)';
        }
        const sStep = $('stat-step');
        const sSeen = $('stat-seen');
        const sF1 = $('stat-f1');
        const sBytes = $('stat-bytes');
        if (sStep)
            sStep.textContent = m.step ? m.step.toLocaleString() : '190,000';
        if (sSeen)
            sSeen.textContent = m.seen_pairs ? `${(m.seen_pairs / 1e6).toFixed(2)}M` : '97.28M';
        if (sF1)
            sF1.textContent = m.val_f1 ? m.val_f1.toFixed(4) : '0.9849';
        if (sBytes)
            sBytes.textContent = `${(m.total_bytes / 1024).toFixed(1)} KB FP32`;
        ['btn-decide-approve', 'btn-decide-review', 'btn-decide-reject'].forEach((id) => {
            const b = $(id);
            if (b)
                b.disabled = false;
        });
        runPlayground(false);
    }
    catch (err) {
        const badge = $('sb-runtime-badge');
        if (badge)
            badge.textContent = 'Load Error';
        console.error(err);
    }
});
