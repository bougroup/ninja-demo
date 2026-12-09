const STORAGE_KEY = 'ninjaaml:demo-state';
const INITIAL_AML_STATE = {
    currentStep: 1,
    subject: {
        firstName: 'James',
        lastName: 'Bond',
        bvn: '77777777777',
        dob: '1975-01-01',
        amountNaira: 4500000,
        purpose: 'Cross-border supplier settlement (USD)',
        screenScope: 'both',
        verified: false,
    },
    screening: {
        completed: false,
    },
    complianceCase: {},
    logs: [],
};
function loadAmlState() {
    try {
        const raw = sessionStorage.getItem(STORAGE_KEY);
        if (!raw)
            return structuredClone(INITIAL_AML_STATE);
        return JSON.parse(raw);
    }
    catch {
        return structuredClone(INITIAL_AML_STATE);
    }
}
function saveAmlState(state) {
    try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
    catch { }
}
function resetAmlDemoState() {
    try {
        sessionStorage.removeItem(STORAGE_KEY);
    }
    catch { }
}
function isAmlStep1Complete(state) {
    return state.subject.verified === true;
}
function isAmlStep2Complete(state) {
    return isAmlStep1Complete(state) && state.screening.completed === true;
}
function canAccessAmlStep(step, state) {
    if (step === 1)
        return { allowed: true };
    if (step === 2) {
        if (!isAmlStep1Complete(state)) {
            return { allowed: false, reason: 'Step 1 (Identity Check) required first' };
        }
        return { allowed: true };
    }
    if (step === 3) {
        if (!isAmlStep1Complete(state)) {
            return { allowed: false, reason: 'Step 1 (Identity Check) required first' };
        }
        if (!isAmlStep2Complete(state)) {
            return { allowed: false, reason: 'Step 2 (AML & PEP Screen) required first' };
        }
        return { allowed: true };
    }
    return { allowed: false };
}

export { INITIAL_AML_STATE, canAccessAmlStep, isAmlStep1Complete, isAmlStep2Complete, loadAmlState, resetAmlDemoState, saveAmlState };
