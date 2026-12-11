import { initFloatingWhatsapp } from './lib/floatingWhatsapp.js';

document.addEventListener('DOMContentLoaded', () => {
    initFloatingWhatsapp();
    const resetBtn = document.getElementById('global-reset-btn');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            window.dispatchEvent(new CustomEvent('ninjaai:reset'));
        });
    }
    document.querySelectorAll('#ai-mode-stepper .checkpoint-step').forEach((btn) => {
        btn.addEventListener('click', () => {
            const mode = btn.dataset.mode || 'game';
            window.dispatchEvent(new CustomEvent('ninjaai:switch-mode', { detail: { mode } }));
        });
    });
});
