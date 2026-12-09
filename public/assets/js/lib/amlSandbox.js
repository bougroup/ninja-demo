// Official Ninja AML, Global Sanctions & Nigerian Domestic PEP Sandbox fixtures
// Matching backend/service/identity/identity_sandbox.go & backend/service/aml/aml_sandbox.go:
//   - 77777777777 -> James Bond (SandboxIdFound - Clean, no AML/PEP hit)
//   - 66666666666 -> Alex Watchlist (SandboxIdAmlHit - triggers aml.HitTrigger "watchlist")
//   - 55555555555 -> SandboxIdNotFound (unregistered ID)
//   - 00000000000 -> SandboxIdError (simulated upstream error)
const OFFICIAL_SANDBOX_IDS = {
    FOUND_CLEAN: '77777777777',
    AML_HIT: '66666666666',
    NOT_FOUND: '55555555555',
    ERROR: '00000000000',
};
const SANDBOX_AML_PROFILES = {
    CLEAN: {
        firstName: 'James',
        lastName: 'Bond',
        bvn: OFFICIAL_SANDBOX_IDS.FOUND_CLEAN,
        dob: '1975-01-01',
        transactionAmountNaira: 4500000,
        purpose: 'Cross-border supplier settlement (USD)',
        scope: 'both',
    },
    DOMESTIC_PEP: {
        firstName: 'Alex',
        lastName: 'Watchlist',
        bvn: OFFICIAL_SANDBOX_IDS.AML_HIT,
        dob: '1975-01-01',
        transactionAmountNaira: 35000000,
        purpose: 'Ikoyi commercial property deposit (Domestic PEP Check)',
        scope: 'domestic_only',
    },
    GLOBAL_SANCTIONS: {
        firstName: 'Alex',
        lastName: 'Watchlist',
        bvn: OFFICIAL_SANDBOX_IDS.AML_HIT,
        dob: '1975-01-01',
        transactionAmountNaira: 120000000,
        purpose: 'Offshore wire transfer & FX settlement (Global Sanctions Check)',
        scope: 'both',
    },
    NOT_FOUND: {
        firstName: 'Unknown',
        lastName: 'Customer',
        bvn: OFFICIAL_SANDBOX_IDS.NOT_FOUND,
        dob: '1988-08-08',
        transactionAmountNaira: 8500000,
        purpose: 'Unverified BVN transfer attempt',
        scope: 'both',
    },
};
function getSandboxAmlScreen(input) {
    const name = String(input.full_name || '').trim();
    const lower = name.toLowerCase();
    const idNum = String(input.id_number || OFFICIAL_SANDBOX_IDS.FOUND_CLEAN);
    const subjectType = input.subject_type || 'individual';
    const checkDomestic = input.check_domestic !== false;
    const checkGlobal = input.check_global !== false;
    const now = new Date().toISOString();
    // Official Ninja AML trigger: name contains "watchlist" OR id is 66666666666 (SandboxIdAmlHit)
    const isWatchlistHit = lower.includes('watchlist') || idNum === OFFICIAL_SANDBOX_IDS.AML_HIT;
    // Domestic PEP only (or explicit domestic PEP simulation)
    if (isWatchlistHit && checkDomestic && !checkGlobal) {
        return {
            status: 200,
            body: {
                status: 'success',
                data: {
                    subject_name: name || 'ALEX WATCHLIST',
                    subject_type: subjectType,
                    id_number: idNum,
                    screened_at: now,
                    domestic_aml: {
                        status: 'flagged',
                        hit: true,
                        categories: { pep: 1 },
                    },
                    global_aml: {
                        status: 'cleared',
                        hit: false,
                        categories: {},
                    },
                    risk_level: 'MEDIUM_EDD',
                    recommendation: 'PEP_REVIEW',
                    summary: 'Matched on Nigerian Domestic Politically Exposed Persons (PEP) list via Ninja Local AML. Not automatically criminal, but CBN AML/CFT & SCUML rules legally require Enhanced Due Diligence (EDD) and Source of Funds verification before approving high-value transactions.',
                    matches: [
                        {
                            list_name: 'Nigeria Domestic PEP Registry',
                            list_type: 'DOMESTIC_PEP',
                            jurisdiction: 'Nigeria (Federal)',
                            matched_name: name || 'ALEX WATCHLIST',
                            match_score: 98,
                            category: 'Politically Exposed Person (Domestic PEP)',
                            details: 'Requires Senior Compliance Officer approval and documented Source of Wealth / Source of Funds under CBN AML/CFT Regulations.',
                            source_authority: 'Ninja Local AML (Domestic Watchlist)',
                        },
                    ],
                },
            },
        };
    }
    // Global Sanctions (and optionally Domestic PEP) hit
    if (isWatchlistHit && checkGlobal) {
        return {
            status: 200,
            body: {
                status: 'success',
                data: {
                    subject_name: name || 'ALEX WATCHLIST',
                    subject_type: subjectType,
                    id_number: idNum,
                    screened_at: now,
                    domestic_aml: checkDomestic
                        ? { status: 'flagged', hit: true, categories: { pep: 1 } }
                        : { status: 'cleared', hit: false, categories: {} },
                    global_aml: {
                        status: 'flagged',
                        hit: true,
                        categories: { sanctions: 1, watchLists: 1 },
                    },
                    risk_level: 'HIGH_BLOCK',
                    recommendation: 'SANCTIONS_BLOCK',
                    summary: 'CRITICAL MATCH on International Sanctions & Watchlists via Ninja Global AML. Transaction must be blocked immediately and escalated to the Money Laundering Reporting Officer (MLRO) for Suspicious Transaction Report (STR) filing with NFIU.',
                    matches: [
                        {
                            list_name: 'OFAC SDN & Consolidated Global Sanctions',
                            list_type: 'GLOBAL_SANCTIONS',
                            jurisdiction: 'International (OFAC / UN / EU / UK)',
                            matched_name: name || 'ALEX WATCHLIST',
                            match_score: 99,
                            category: 'International Financial Sanctions',
                            details: 'Asset freeze and correspondent banking restriction. Processing funds exposes institution to CBN penalties and correspondent account termination.',
                            source_authority: 'Ninja Global AML',
                        },
                        {
                            list_name: 'International Enforcement Watchlist',
                            list_type: 'WATCHLIST',
                            jurisdiction: 'Cross-Border',
                            matched_name: name || 'ALEX WATCHLIST',
                            match_score: 94,
                            category: 'Financial Crime Watchlist',
                            details: 'Flagged for cross-border illicit financial flows. Immediate compliance block required.',
                            source_authority: 'Ninja Global AML',
                        },
                    ],
                },
            },
        };
    }
    // Clean Customer (77777777777 James Bond or any non-watchlist name)
    return {
        status: 200,
        body: {
            status: 'success',
            data: {
                subject_name: name || 'JAMES BOND',
                subject_type: subjectType,
                id_number: idNum,
                screened_at: now,
                domestic_aml: {
                    status: 'cleared',
                    hit: false,
                    categories: {},
                },
                global_aml: {
                    status: 'cleared',
                    hit: false,
                    categories: {},
                },
                risk_level: 'LOW',
                recommendation: 'CLEAR',
                summary: 'No matches found across Nigerian Domestic PEP watchlists or Global Sanctions databases (OFAC, UN, EU, UK). Safe to proceed with standard onboarding and transaction settlement.',
                matches: [],
            },
        },
    };
}

export { OFFICIAL_SANDBOX_IDS, SANDBOX_AML_PROFILES, getSandboxAmlScreen };
