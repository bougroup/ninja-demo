// Server-side handler for POST /api/aml/screen.
// Uses official Ninja AML sandbox fixtures matching backend/service/aml/aml_sandbox.go:
//   - Name containing "watchlist" OR id_number === "66666666666" (SandboxIdAmlHit) triggers AML/PEP hit
//   - check_domestic: true, check_global: false -> Nigerian Domestic PEP (PEP_REVIEW)
//   - check_global: true -> Global Sanctions & Watchlists (SANCTIONS_BLOCK)
//   - 77777777777 / James Bond -> CLEAR

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' })
    return
  }

  const name = String(req.body?.full_name || req.body?.name || '').trim()
  const lower = name.toLowerCase()
  const idNum = String(req.body?.id_number || '77777777777')
  const subjectType = req.body?.subject_type || 'individual'
  const checkDomestic = req.body?.check_domestic !== false
  const checkGlobal = req.body?.check_global !== false
  const now = new Date().toISOString()

  const isWatchlistHit = lower.includes('watchlist') || idNum === '66666666666'

  if (isWatchlistHit && checkDomestic && !checkGlobal) {
    res.status(200).json({
      status: 'success',
      data: {
        subject_name: name || 'ALEX WATCHLIST',
        subject_type: subjectType,
        id_number: idNum,
        screened_at: now,
        domestic_aml: { status: 'flagged', hit: true, categories: { pep: 1 } },
        global_aml: { status: 'cleared', hit: false, categories: {} },
        risk_level: 'MEDIUM_EDD',
        recommendation: 'PEP_REVIEW',
        summary:
          'Matched on Nigerian Domestic Politically Exposed Persons (PEP) list via Ninja Local AML. CBN AML/CFT & SCUML rules require Enhanced Due Diligence (EDD) and Source of Funds verification.',
        matches: [
          {
            list_name: 'Nigeria Domestic PEP Registry',
            list_type: 'DOMESTIC_PEP',
            jurisdiction: 'Nigeria (Federal)',
            matched_name: name || 'ALEX WATCHLIST',
            match_score: 98,
            category: 'Politically Exposed Person (Domestic PEP)',
            details:
              'Requires Senior Compliance Officer approval and documented Source of Funds under CBN AML/CFT Regulations.',
            source_authority: 'Ninja Local AML (Domestic Watchlist)',
          },
        ],
      },
    })
    return
  }

  if (isWatchlistHit && checkGlobal) {
    res.status(200).json({
      status: 'success',
      data: {
        subject_name: name || 'ALEX WATCHLIST',
        subject_type: subjectType,
        id_number: idNum,
        screened_at: now,
        domestic_aml: checkDomestic
          ? { status: 'flagged', hit: true, categories: { pep: 1 } }
          : { status: 'cleared', hit: false, categories: {} },
        global_aml: { status: 'flagged', hit: true, categories: { sanctions: 1, watchLists: 1 } },
        risk_level: 'HIGH_BLOCK',
        recommendation: 'SANCTIONS_BLOCK',
        summary:
          'CRITICAL MATCH on International Sanctions & Watchlists via Ninja Global AML. Block transaction immediately and escalate to MLRO for NFIU STR filing.',
        matches: [
          {
            list_name: 'OFAC SDN & Consolidated Global Sanctions',
            list_type: 'GLOBAL_SANCTIONS',
            jurisdiction: 'International (OFAC / UN / EU / UK)',
            matched_name: name || 'ALEX WATCHLIST',
            match_score: 99,
            category: 'International Financial Sanctions',
            details: 'Asset freeze and correspondent banking restriction. Immediate compliance block required.',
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
    })
    return
  }

  res.status(200).json({
    status: 'success',
    data: {
      subject_name: name || 'JAMES BOND',
      subject_type: subjectType,
      id_number: idNum,
      screened_at: now,
      domestic_aml: { status: 'cleared', hit: false, categories: {} },
      global_aml: { status: 'cleared', hit: false, categories: {} },
      risk_level: 'LOW',
      recommendation: 'CLEAR',
      summary:
        'No matches found across Nigerian Domestic PEP watchlists or Global Sanctions databases (OFAC, UN, EU, UK). Safe to proceed.',
      matches: [],
    },
  })
}
