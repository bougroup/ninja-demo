import { loadAmlState, isAmlStep1Complete, canAccessAmlStep, isAmlStep2Complete, resetAmlDemoState } from './lib/amlState.js';
import { initFloatingWhatsapp } from './lib/floatingWhatsapp.js';

function formatNaira(val) {
    return new Intl.NumberFormat('en-NG', {
        style: 'currency',
        currency: 'NGN',
        maximumFractionDigits: 0,
    }).format(val || 0);
}
function updateAmlNavFromState(state) {
    const current = state || loadAmlState();
    const nameEl = document.getElementById('nav-aml-name');
    const statusEl = document.getElementById('nav-aml-status');
    const amountEl = document.getElementById('nav-aml-amount');
    const isVerified = isAmlStep1Complete(current);
    const screenRes = current.screening.result;
    if (nameEl) {
        nameEl.textContent = isVerified
            ? `${current.subject.firstName} ${current.subject.lastName}`.trim()
            : 'Guest Customer';
    }
    if (amountEl) {
        amountEl.textContent = formatNaira(current.subject.amountNaira);
    }
    if (statusEl) {
        statusEl.removeAttribute('style');
        if (screenRes?.recommendation === 'SANCTIONS_BLOCK') {
            statusEl.textContent = 'Sanctions Hit';
            statusEl.className = 'player-status-badge';
            statusEl.style.background = 'rgba(239, 68, 68, 0.2)';
            statusEl.style.color = '#f87171';
        }
        else if (screenRes?.recommendation === 'PEP_REVIEW') {
            statusEl.textContent = 'Domestic PEP';
            statusEl.className = 'player-status-badge';
            statusEl.style.background = 'rgba(245, 158, 11, 0.2)';
            statusEl.style.color = '#fbbf24';
        }
        else if (screenRes?.recommendation === 'CLEAR') {
            statusEl.textContent = 'AML Cleared';
            statusEl.className = 'player-status-badge badge-verified';
        }
        else if (isVerified) {
            statusEl.textContent = 'ID Verified';
            statusEl.className = 'player-status-badge badge-verified';
        }
        else {
            statusEl.textContent = 'Unscreened';
            statusEl.className = 'player-status-badge';
        }
    }
    [1, 2, 3].forEach((step) => {
        const btn = document.getElementById(`step-nav-${step}`);
        if (btn) {
            const access = canAccessAmlStep(step, current);
            if (step === current.currentStep) {
                btn.className = 'checkpoint-step active';
                btn.removeAttribute('title');
            }
            else if (!access.allowed) {
                btn.className = 'checkpoint-step locked';
                btn.title = access.reason || 'Complete previous steps first';
            }
            else if ((step === 1 && isAmlStep1Complete(current)) ||
                (step === 2 && isAmlStep2Complete(current))) {
                btn.className = 'checkpoint-step completed';
                btn.removeAttribute('title');
            }
            else {
                btn.className = 'checkpoint-step';
                btn.removeAttribute('title');
            }
        }
    });
}
function initAmlNav() {
    updateAmlNavFromState();
    initFloatingWhatsapp();
    [1, 2, 3].forEach((step) => {
        const btn = document.getElementById(`step-nav-${step}`);
        btn?.addEventListener('click', () => {
            window.dispatchEvent(new CustomEvent('ninjaaml:navigate-step', { detail: { step } }));
        });
    });
    const resetBtn = document.getElementById('global-reset-btn');
    resetBtn?.addEventListener('click', () => {
        if (confirm('Start the AML & PEP screening demo afresh? This clears screening results and the API log.')) {
            resetBtn.disabled = true;
            resetBtn.textContent = 'Resetting...';
            resetAmlDemoState();
            try {
                sessionStorage.clear();
            }
            catch { }
            window.location.replace(window.location.pathname);
        }
    });
    window.addEventListener('ninjaaml:state-updated', (e) => {
        updateAmlNavFromState(e.detail?.state);
    });
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAmlNav);
}
else {
    initAmlNav();
}

export { updateAmlNavFromState };
