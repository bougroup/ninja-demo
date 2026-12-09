import type { AmlScreenResult, AmlScreenScope } from './amlSandbox'

export interface AmlTelemetryLog {
  id: string
  timestamp: string
  step: string
  method: 'GET' | 'POST'
  endpoint: string
  status: number
  durationMs: number
  request: any
  response: any
}

export interface AmlDemoState {
  currentStep: 1 | 2 | 3
  subject: {
    firstName: string
    lastName: string
    bvn: string
    dob: string
    amountNaira: number
    purpose: string
    screenScope: AmlScreenScope
    verified: boolean
  }
  screening: {
    completed: boolean
    result?: AmlScreenResult
  }
  complianceCase: {
    caseId?: string
    decision?: 'APPROVED' | 'EDD_REQUESTED' | 'BLOCKED_STR_FILED'
    notes?: string
    decidedAt?: string
  }
  logs: AmlTelemetryLog[]
}

const STORAGE_KEY = 'ninjaaml:demo-state'

export const INITIAL_AML_STATE: AmlDemoState = {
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
}

export function loadAmlState(): AmlDemoState {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return structuredClone(INITIAL_AML_STATE)
    return JSON.parse(raw)
  } catch {
    return structuredClone(INITIAL_AML_STATE)
  }
}

export function saveAmlState(state: AmlDemoState): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {}
}

export function resetAmlDemoState(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {}
}

export function isAmlStep1Complete(state: AmlDemoState): boolean {
  return state.subject.verified === true
}

export function isAmlStep2Complete(state: AmlDemoState): boolean {
  return isAmlStep1Complete(state) && state.screening.completed === true
}

export function canAccessAmlStep(step: 1 | 2 | 3, state: AmlDemoState): { allowed: boolean; reason?: string } {
  if (step === 1) return { allowed: true }
  if (step === 2) {
    if (!isAmlStep1Complete(state)) {
      return { allowed: false, reason: 'Step 1 (Identity Check) required first' }
    }
    return { allowed: true }
  }
  if (step === 3) {
    if (!isAmlStep1Complete(state)) {
      return { allowed: false, reason: 'Step 1 (Identity Check) required first' }
    }
    if (!isAmlStep2Complete(state)) {
      return { allowed: false, reason: 'Step 2 (AML & PEP Screen) required first' }
    }
    return { allowed: true }
  }
  return { allowed: false }
}
