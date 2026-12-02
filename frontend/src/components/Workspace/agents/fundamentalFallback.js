const toNum = (val) => {
  if (val === null || val === undefined || val === "Not Available") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
};

const getLatestFromStmt = (stmtBlock, keys) => {
  if (!stmtBlock?.statement) return null;
  const dates = stmtBlock.dates?.length ? stmtBlock.dates : Object.keys(stmtBlock.statement);
  for (const key of keys) {
    for (const d of dates) {
      const val = toNum(stmtBlock.statement[d]?.[key]);
      if (val !== null) return val;
    }
  }
  return null;
};

const getTtmOrLatest = (quarterlyBlock, annualBlock, keys) => {
  if (quarterlyBlock?.statement) {
    const qDates = (quarterlyBlock.dates?.length ? quarterlyBlock.dates : Object.keys(quarterlyBlock.statement)).slice(0, 4);
    if (qDates.length === 4) {
      for (const key of keys) {
        const vals = qDates.map((d) => toNum(quarterlyBlock.statement[d]?.[key])).filter((v) => v !== null);
        if (vals.length === 4) {
          return vals.reduce((sum, v) => sum + v, 0);
        }
      }
    }
  }
  return getLatestFromStmt(annualBlock, keys);
};

/**
 * Derives missing financial ratios directly from stockResult.financial_statements,
 * company_profile.market_cap, and ohlcv_data whenever the backend .info endpoint
 * was throttled or returned null ratios.
 */
export function enrichFundamentalData(fundamentalData, stockResult) {
  if (!fundamentalData && !stockResult) return null;

  const baseRatios = fundamentalData?.ratios || {};
  const fs = stockResult?.financial_statements || {};
  const annual = fs.annual || fs;
  const quarterly = fs.quarterly || {};

  const incA = annual.income_statement;
  const balA = annual.balance_sheet;
  const cfA = annual.cash_flow;
  const incQ = quarterly.income_statement;

  const tradingCurrency =
    stockResult?.source_metadata?.currency || fundamentalData?.currency || "USD";

  const ohlcv = stockResult?.ohlcv_data || [];
  const latestClose = ohlcv.length ? toNum(ohlcv[ohlcv.length - 1]?.Close) : null;
  const shares = getLatestFromStmt(balA, ["Ordinary Shares Number", "Share Issued"]);

  let marketCap = toNum(fundamentalData?.market_cap) ?? toNum(stockResult?.company_profile?.market_cap);
  if (!marketCap && latestClose && shares) {
    marketCap = latestClose * shares;
  }

  const totalRevenue = getTtmOrLatest(incQ, incA, ["Total Revenue", "Operating Revenue", "Revenue"]);
  const costOfRev = getTtmOrLatest(incQ, incA, ["Cost Of Revenue", "Reconciled Cost Of Revenue"]);
  let grossProfit = getTtmOrLatest(incQ, incA, ["Gross Profit"]);
  if (grossProfit === null && totalRevenue !== null && costOfRev !== null) {
    grossProfit = totalRevenue - costOfRev;
  }

  const operatingIncome = getTtmOrLatest(incQ, incA, [
    "Operating Income",
    "Total Operating Income As Reported",
    "EBIT",
  ]);
  const netIncome = getTtmOrLatest(incQ, incA, [
    "Net Income",
    "Net Income Common Stockholders",
    "Net Income Continuous Operations",
  ]);
  let ebitda = getTtmOrLatest(incQ, incA, ["EBITDA", "Normalized EBITDA"]);
  if (ebitda === null && operatingIncome !== null) {
    const dep = getTtmOrLatest(incQ, incA, ["Reconciled Depreciation", "Depreciation And Amortization"]);
    if (dep !== null) ebitda = operatingIncome + Math.abs(dep);
  }

  const equity = getLatestFromStmt(balA, [
    "Stockholders Equity",
    "Common Stock Equity",
    "Total Equity Gross Minority Interest",
  ]);
  const totalAssets = getLatestFromStmt(balA, ["Total Assets"]);
  let totalDebt = getLatestFromStmt(balA, ["Total Debt", "Long Term Debt And Capital Lease Obligation"]);
  if (totalDebt === null && balA?.statement) {
    const lt = getLatestFromStmt(balA, ["Long Term Debt"]) ?? 0;
    const st = getLatestFromStmt(balA, ["Current Debt", "Current Debt And Capital Lease Obligation"]) ?? 0;
    if (lt > 0 || st > 0) totalDebt = lt + st;
  }

  const currentAssets = getLatestFromStmt(balA, ["Current Assets"]);
  const currentLiabilities = getLatestFromStmt(balA, ["Current Liabilities"]);
  const inventory = getLatestFromStmt(balA, ["Inventory"]) ?? 0;
  const cashEquiv = getLatestFromStmt(balA, [
    "Cash And Cash Equivalents",
    "Cash Cash Equivalents And Short Term Investments",
    "End Cash Position",
  ]);
  const divPaid = getLatestFromStmt(cfA, ["Cash Dividends Paid", "Common Stock Dividend Paid"]);

  // Detect USD statement currency vs INR market cap (e.g., Indian ADRs like INFY.NS)
  let finCurrency = fundamentalData?.financial_currency || tradingCurrency;
  let fxRate = 1.0;
  if (
    tradingCurrency === "INR" &&
    marketCap &&
    totalRevenue &&
    totalRevenue > 0 &&
    marketCap / totalRevenue > 75 &&
    totalRevenue < 1e11
  ) {
    finCurrency = "USD";
    fxRate = 85.0; // Conservative USD/INR fallback when backend hasn't supplied FX
  }

  const adjNet = netIncome !== null ? netIncome * fxRate : null;
  const adjEquity = equity !== null ? equity * fxRate : null;
  const adjEbitda = ebitda !== null ? ebitda * fxRate : null;
  const adjDebt = totalDebt !== null ? totalDebt * fxRate : 0;
  const adjCash = cashEquiv !== null ? cashEquiv * fxRate : 0;
  const adjDivPaid = divPaid !== null ? Math.abs(divPaid) * fxRate : null;

  const round2 = (v) => (v !== null && Number.isFinite(v) ? Math.round(v * 100) / 100 : null);

  const mergedRatios = {
    pe_ratio:
      baseRatios.pe_ratio ??
      (marketCap && adjNet && adjNet > 0 ? round2(marketCap / adjNet) : null),
    forward_pe: baseRatios.forward_pe ?? null,
    pb_ratio:
      baseRatios.pb_ratio ??
      (marketCap && adjEquity && adjEquity > 0 ? round2(marketCap / adjEquity) : null),
    roe:
      baseRatios.roe ??
      (netIncome !== null && equity && equity > 0 ? round2((netIncome / equity) * 100) : null),
    roa:
      baseRatios.roa ??
      (netIncome !== null && totalAssets && totalAssets > 0
        ? round2((netIncome / totalAssets) * 100)
        : null),
    debt_to_equity:
      baseRatios.debt_to_equity ??
      (totalDebt !== null && equity && equity > 0 ? round2((totalDebt / equity) * 100) : null),
    current_ratio:
      baseRatios.current_ratio ??
      (currentAssets !== null && currentLiabilities && currentLiabilities > 0
        ? round2(currentAssets / currentLiabilities)
        : null),
    quick_ratio:
      baseRatios.quick_ratio ??
      (currentAssets !== null && currentLiabilities && currentLiabilities > 0
        ? round2((currentAssets - inventory) / currentLiabilities)
        : null),
    gross_margin:
      baseRatios.gross_margin ??
      (grossProfit !== null && totalRevenue && totalRevenue > 0
        ? round2((grossProfit / totalRevenue) * 100)
        : null),
    operating_margin:
      baseRatios.operating_margin ??
      (operatingIncome !== null && totalRevenue && totalRevenue > 0
        ? round2((operatingIncome / totalRevenue) * 100)
        : null),
    net_margin:
      baseRatios.net_margin ??
      (netIncome !== null && totalRevenue && totalRevenue > 0
        ? round2((netIncome / totalRevenue) * 100)
        : null),
    dividend_yield:
      baseRatios.dividend_yield ??
      (marketCap && adjDivPaid && adjDivPaid > 0 ? round2((adjDivPaid / marketCap) * 100) : null),
    ev_to_ebitda:
      baseRatios.ev_to_ebitda ??
      (marketCap && adjEbitda && adjEbitda > 0
        ? round2((marketCap + adjDebt - adjCash) / adjEbitda)
        : null),
  };

  const ratioFieldMap = [
    ["pe_ratio", "trailingPE"],
    ["forward_pe", "forwardPE"],
    ["pb_ratio", "priceToBook"],
    ["roe", "returnOnEquity"],
    ["roa", "returnOnAssets"],
    ["debt_to_equity", "debtToEquity"],
    ["current_ratio", "currentRatio"],
    ["quick_ratio", "quickRatio"],
    ["gross_margin", "grossMargins"],
    ["operating_margin", "operatingMargins"],
    ["net_margin", "profitMargins"],
    ["dividend_yield", "dividendYield"],
    ["ev_to_ebitda", "enterpriseToEbitda"],
  ];

  const remainingMissing = ratioFieldMap
    .filter(([prop]) => mergedRatios[prop] === null || mergedRatios[prop] === undefined)
    .map(([, label]) => label);

  // Recompute assessments & score if backend had partial/unavailable text
  let profitabilityAssessment = fundamentalData?.profitability_assessment || "";
  if (!profitabilityAssessment || profitabilityAssessment.includes("partially unavailable")) {
    const pts = [];
    if (mergedRatios.operating_margin !== null) {
      pts.push(`Operating margin stands at ${mergedRatios.operating_margin}%.`);
    }
    if (mergedRatios.roe !== null) {
      pts.push(`Return on Equity (ROE) is ${mergedRatios.roe}%.`);
    }
    if (pts.length) profitabilityAssessment = pts.join(" ");
  }

  let debtAssessment = fundamentalData?.debt_stability_assessment || "";
  if (!debtAssessment || debtAssessment.includes("partially unavailable")) {
    const pts = [];
    if (mergedRatios.debt_to_equity !== null) {
      pts.push(`Debt-to-Equity ratio is ${mergedRatios.debt_to_equity}%.`);
    }
    if (mergedRatios.current_ratio !== null) {
      pts.push(`Short-term Current Ratio is ${mergedRatios.current_ratio}x.`);
    }
    if (pts.length) debtAssessment = pts.join(" ");
  }

  let score = fundamentalData?.overall_fundamental_score ?? 50;
  let rating = fundamentalData?.rating || "Moderate";
  const hadAllNullBackend = Object.values(baseRatios).every((v) => v === null || v === undefined);
  if (hadAllNullBackend && remainingMissing.length < 13) {
    let s = 50;
    if (mergedRatios.operating_margin !== null) {
      s += mergedRatios.operating_margin > 18 ? 15 : mergedRatios.operating_margin > 10 ? 8 : -10;
    }
    if (mergedRatios.roe !== null) {
      s += mergedRatios.roe > 18 ? 15 : mergedRatios.roe > 10 ? 8 : -5;
    }
    if (mergedRatios.debt_to_equity !== null) {
      s += mergedRatios.debt_to_equity < 40 ? 10 : mergedRatios.debt_to_equity > 100 ? -10 : 0;
    }
    if (mergedRatios.current_ratio !== null) {
      s += mergedRatios.current_ratio >= 1.4 ? 10 : mergedRatios.current_ratio < 1 ? -5 : 2;
    }
    score = Math.max(5, Math.min(95, Math.round(s * 10) / 10));
    rating = score >= 80 ? "Strong" : score >= 65 ? "Healthy" : score >= 50 ? "Moderate" : score >= 35 ? "Caution" : "Weak";
  }

  return {
    ...fundamentalData,
    financial_currency: finCurrency,
    ratios: mergedRatios,
    missing_data_fields: remainingMissing,
    profitability_assessment: profitabilityAssessment,
    debt_stability_assessment: debtAssessment,
    overall_fundamental_score: score,
    rating,
  };
}
