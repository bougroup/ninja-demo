// Official Ninja AML, Global Sanctions & Nigerian Domestic PEP Sandbox fixtures
// Matching backend/service/aml (aml.Domestic & aml.Global)
const SANDBOX_AML_PROFILES = {
    CLEAN: {
        firstName: 'James',
        lastName: 'Bond',
        bvn: '77777777777',
        dob: '1975-01-01',
        transactionAmountNaira: 4500000,
        purpose: 'Cross-border supplier settlement (USD)',
    },
    DOMESTIC_PEP: {
        firstName: 'Alhaji',
        lastName: 'Suleiman Watchlist-PEP',
        bvn: '88888888888',
        dob: '1966-04-19',
        transactionAmountNaira: 35000000,
        purpose: 'Ikoyi commercial property deposit',
    },
    GLOBAL_SANCTIONS: {
        firstName: 'Viktor',
        lastName: 'Petrov Watchlist',
        bvn: '99999999999',
        dob: '1971-11-03',
        transactionAmountNaira: 120000000,
        purpose: 'Offshore wire transfer & FX settlement',
    },
};
function getSandboxAmlScreen(input) {
    const name = String(input.full_name || '').trim();
    const lower = name.toLowerCase();
    const idNum = String(input.id_number || '77777777777');
    const subjectType = input.subject_type || 'individual';
    const now = new Date().toISOString();
    // Domestic PEP scenario
    if (lower.includes('pep') || idNum === '88888888888') {
        return {
            status: 200,
            body: {
                status: 'success',
                data: {
                    subject_name: name || 'ALHAJI SULEIMAN WATCHLIST-PEP',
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
                    summary: 'Matched on Nigerian Domestic Politically Exposed Persons (PEP) list. Not automatically criminal, but Nigerian AML/CFT & CBN rules legally require Enhanced Due Diligence (EDD) and Source of Funds verification before approving high-value transactions.',
                    matches: [
                        {
                            list_name: 'Nigeria Domestic PEP Registry',
                            list_type: 'DOMESTIC_PEP',
                            jurisdiction: 'Nigeria (Federal)',
                            matched_name: name || 'ALHAJI SULEIMAN WATCHLIST-PEP',
                            match_score: 98,
                            category: 'Politically Exposed Person (Former Senior Public Official)',
                            details: 'Requires Senior Compliance Officer approval and documented Source of Wealth / Source of Funds under CBN AML/CFT Regulations.',
                            source_authority: 'Domestic Watchlist & Public Office Records',
                        },
                    ],
                },
            },
        };
    }
    // Global Sanctions scenario
    if (lower.includes('watchlist') || lower.includes('viktor') || idNum === '99999999999') {
        return {
            status: 200,
            body: {
                status: 'success',
                data: {
                    subject_name: name || 'VIKTOR PETROV WATCHLIST',
                    subject_type: subjectType,
                    id_number: idNum,
                    screened_at: now,
                    domestic_aml: {
                        status: 'cleared',
                        hit: false,
                        categories: {},
                    },
                    global_aml: {
                        status: 'flagged',
                        hit: true,
                        categories: { sanctions: 1, watchLists: 1 },
                    },
                    risk_level: 'HIGH_BLOCK',
                    recommendation: 'SANCTIONS_BLOCK',
                    summary: 'CRITICAL MATCH on International Sanctions & Watchlists. Transaction must be blocked immediately and escalated to the Money Laundering Reporting Officer (MLRO) for Suspicious Transaction Report (STR) filing with NFIU.',
                    matches: [
                        {
                            list_name: 'OFAC SDN & Consolidated Global Sanctions',
                            list_type: 'GLOBAL_SANCTIONS',
                            jurisdiction: 'International (OFAC / UN / EU)',
                            matched_name: name || 'VIKTOR PETROV WATCHLIST',
                            match_score: 99,
                            category: 'International Financial Sanctions',
                            details: 'Asset freeze and correspondent banking restriction. Processing funds exposes institution to CBN penalties and correspondent account termination.',
                            source_authority: 'Global Sanctions Aggregator',
                        },
                        {
                            list_name: 'International Enforcement Watchlist',
                            list_type: 'WATCHLIST',
                            jurisdiction: 'Cross-Border',
                            matched_name: name || 'VIKTOR PETROV WATCHLIST',
                            match_score: 94,
                            category: 'Financial Crime Watchlist',
                            details: 'Flagged for cross-border illicit financial flows. Immediate compliance block required.',
                            source_authority: 'Global AML Database',
                        },
                    ],
                },
            },
        };
    }
    // Clean Customer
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

export { SANDBOX_AML_PROFILES, getSandboxAmlScreen };
