import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import {
  TrendingUp,
  Scale,
  DollarSign,
  AlertCircle,
  Info,
  BarChart3,
} from "lucide-react";
import AgentPageShell from "./AgentPageShell";
import Scroll3DMotionBox from "../Scroll3DMotionBox";
import FinancialStatementsView from "../FinancialStatementsView";
import AnimatedCounter from "../AnimatedCounter";
import { enrichFundamentalData } from "./fundamentalFallback";

const formatCompactCurrency = (val, currency = "USD") => {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return "N/A";
  const num = Number(val);
  const sym = currency === "INR" ? "₹" : currency === "USD" ? "$" : `${currency} `;
  if (currency === "INR") {
    const crores = num / 1e7;
    if (Math.abs(crores) >= 1) return `₹${crores.toFixed(1)} Cr`;
  }
  if (Math.abs(num) >= 1e12) return `${sym}${(num / 1e12).toFixed(2)} T`;
  if (Math.abs(num) >= 1e9) return `${sym}${(num / 1e9).toFixed(2)} B`;
  if (Math.abs(num) >= 1e6) return `${sym}${(num / 1e6).toFixed(2)} M`;
  return `${sym}${num.toLocaleString()}`;
};

const getRatingColor = (rating) => {
  if (rating === "Strong" || rating === "Healthy") return "#00ff87";
  if (rating === "Moderate") return "#00e5ff";
  if (rating === "Caution") return "#f59e0b";
  return "#ef4444";
};

export default function FundamentalAgentPage({
  stockResult,
  fundamentalData: rawFundamentalData,
  agentLoading,
  market,
  onNavigate,
  onRunAnalysis,
  onQuickSearch,
}) {
  const fundamentalData = enrichFundamentalData(rawFundamentalData, stockResult);
  const ticker = stockResult?.source_metadata?.ticker || fundamentalData?.ticker || "";
  const currency = stockResult?.source_metadata?.currency || fundamentalData?.currency || "USD";
  const finCurrency = fundamentalData?.financial_currency || currency;
  const ratios = fundamentalData?.ratios || {};
  const hist = fundamentalData?.historical_comparison || {};
  const missingFields = fundamentalData?.missing_data_fields || [];

  const ratioCards = [
    { label: "Trailing P/E", value: ratios.pe_ratio != null ? `${ratios.pe_ratio}x` : "N/A", group: "Valuation" },
    { label: "Forward P/E", value: ratios.forward_pe != null ? `${ratios.forward_pe}x` : "N/A", group: "Valuation" },
    { label: "Price / Book (P/B)", value: ratios.pb_ratio != null ? `${ratios.pb_ratio}x` : "N/A", group: "Valuation" },
    { label: "EV / EBITDA", value: ratios.ev_to_ebitda != null ? `${ratios.ev_to_ebitda}x` : "N/A", group: "Valuation" },
    { label: "Return on Equity (ROE)", value: ratios.roe != null ? `${ratios.roe}%` : "N/A", highlight: ratios.roe >= 15 },
    { label: "Return on Assets (ROA)", value: ratios.roa != null ? `${ratios.roa}%` : "N/A" },
    { label: "Debt / Equity", value: ratios.debt_to_equity != null ? `${ratios.debt_to_equity}` : "N/A" },
    { label: "Current Ratio", value: ratios.current_ratio != null ? `${ratios.current_ratio}x` : "N/A" },
    { label: "Quick Ratio", value: ratios.quick_ratio != null ? `${ratios.quick_ratio}x` : "N/A" },
    { label: "Gross Margin", value: ratios.gross_margin != null ? `${ratios.gross_margin}%` : "N/A" },
    { label: "Operating Margin", value: ratios.operating_margin != null ? `${ratios.operating_margin}%` : "N/A", highlight: ratios.operating_margin >= 15 },
    { label: "Net Profit Margin", value: ratios.net_margin != null ? `${ratios.net_margin}%` : "N/A" },
    { label: "Dividend Yield", value: ratios.dividend_yield != null ? `${ratios.dividend_yield}%` : "N/A" },
  ];

  const histChartData = (hist.period_labels || []).map((label, i) => ({
    period: label,
    revenue: hist.revenue_trend?.[i] ?? null,
    netIncome: hist.net_income_trend?.[i] ?? null,
  }));

  const ratingColor = getRatingColor(fundamentalData?.rating);

  const headerBadge = fundamentalData ? (
    <span
      className="ws-count-badge"
      style={{
        color: ratingColor,
        borderColor: `${ratingColor}55`,
        background: `${ratingColor}14`,
        fontWeight: 700,
      }}
    >
      Rating: {fundamentalData.rating} ({fundamentalData.overall_fundamental_score}/100)
    </span>
  ) : null;

  return (
    <AgentPageShell
      agentId="fundamental"
      stockResult={stockResult}
      agentData={fundamentalData}
      agentLoading={agentLoading}
      market={market}
      onNavigate={onNavigate}
      onRunAnalysis={onRunAnalysis}
      onQuickSearch={onQuickSearch}
      headerBadge={headerBadge}
    >
      {fundamentalData ? (
        <>
          {/* 1. Executive Narrative & Assessments */}
          <Scroll3DMotionBox glowColor="#00ff87">
            <div className="ws-glass-card">
              <div className="ws-card-header">
                <div className="ws-card-title">
                  <TrendingUp size={16} color="#00ff87" />
                  <span>Fundamental Valuation & Health Synthesis</span>
                </div>
                <div className="ws-agent-score-pill" style={{ color: ratingColor, borderColor: `${ratingColor}50` }}>
                  Score: <AnimatedCounter value={Math.round(fundamentalData.overall_fundamental_score)} /> / 100
                </div>
              </div>

              <div className="ws-agent-callout" style={{ borderLeftColor: "#00ff87", background: "rgba(0, 255, 135, 0.06)" }}>
                <Info size={16} color="#00ff87" style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong style={{ color: "#00ff87", fontSize: 11, fontFamily: "var(--ws-font-mono)" }}>
                    EXECUTIVE FUNDAMENTAL SUMMARY:
                  </strong>
                  <p style={{ margin: "4px 0 0", fontSize: 13, lineHeight: 1.55, color: "#e2e8f0" }}>
                    {fundamentalData.summary_explanation}
                  </p>
                </div>
              </div>

              <div className="ws-agent-two-col" style={{ marginTop: 16 }}>
                <div className="ws-agent-subpanel">
                  <h5 style={{ color: "#00ff87" }}>
                    <DollarSign size={13} /> Profitability Assessment
                  </h5>
                  <p>{fundamentalData.profitability_assessment}</p>
                </div>
                <div className="ws-agent-subpanel">
                  <h5 style={{ color: "#00e5ff" }}>
                    <Scale size={13} /> Debt & Capital Stability
                  </h5>
                  <p>{fundamentalData.debt_stability_assessment}</p>
                </div>
              </div>
            </div>
          </Scroll3DMotionBox>

          {/* 2. Financial Ratios Matrix (All 13 Ratios) */}
          <Scroll3DMotionBox glowColor="#00ff87">
            <div className="ws-glass-card">
              <div className="ws-card-header">
                <div className="ws-card-title">
                  <Scale size={16} color="#00ff87" />
                  <span>Valuation, Profitability & Solvency Ratios</span>
                </div>
                <span className="ws-count-badge">{ratioCards.filter((r) => r.value !== "N/A").length} / {ratioCards.length} Metrics Available</span>
              </div>

              <div className="ws-stats-grid">
                {ratioCards.map((item) => (
                  <div key={item.label} className="ws-stat-card">
                    <span className="ws-stat-label">{item.label}</span>
                    <span
                      className={`ws-stat-val ${item.highlight ? "positive" : ""}`}
                      style={{
                        fontSize: 18,
                        color: item.value === "N/A" ? "var(--ws-text-muted)" : undefined,
                      }}
                    >
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>

              {missingFields.length > 0 && (
                <div className="ws-agent-missing-note">
                  <AlertCircle size={14} color="#f59e0b" style={{ flexShrink: 0 }} />
                  <span>
                    Provider data gaps noted for: <strong>{missingFields.join(", ")}</strong>
                  </span>
                </div>
              )}
            </div>
          </Scroll3DMotionBox>

          {/* 3. Historical Revenue & Net Income Comparison */}
          {histChartData.length > 0 && (
            <Scroll3DMotionBox glowColor="#00ff87">
              <div className="ws-glass-card">
                <div className="ws-card-header">
                  <div className="ws-card-title">
                    <BarChart3 size={16} color="#00ff87" />
                    <span>Historical Revenue & Net Income Trajectory ({finCurrency})</span>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {hist.revenue_growth_yoy != null && (
                      <span
                        className={`ws-count-badge ${hist.revenue_growth_yoy >= 0 ? "status-pass" : ""}`}
                        style={{
                          color: hist.revenue_growth_yoy >= 0 ? "#00ff87" : "#ef4444",
                          borderColor: hist.revenue_growth_yoy >= 0 ? "rgba(0,255,135,0.4)" : "rgba(239,68,68,0.4)",
                        }}
                      >
                        YoY Revenue: {hist.revenue_growth_yoy >= 0 ? `+${hist.revenue_growth_yoy}%` : `${hist.revenue_growth_yoy}%`}
                      </span>
                    )}
                    {hist.earnings_growth_yoy != null && (
                      <span
                        className={`ws-count-badge ${hist.earnings_growth_yoy >= 0 ? "status-pass" : ""}`}
                        style={{
                          color: hist.earnings_growth_yoy >= 0 ? "#00e5ff" : "#ef4444",
                          borderColor: hist.earnings_growth_yoy >= 0 ? "rgba(0,229,255,0.4)" : "rgba(239,68,68,0.4)",
                        }}
                      >
                        YoY Earnings: {hist.earnings_growth_yoy >= 0 ? `+${hist.earnings_growth_yoy}%` : `${hist.earnings_growth_yoy}%`}
                      </span>
                    )}
                  </div>
                </div>

                <div style={{ width: "100%", height: 280 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={histChartData} margin={{ top: 10, right: 16, left: 6, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255, 255, 255, 0.05)" vertical={false} />
                      <XAxis dataKey="period" stroke="#64748b" fontSize={11} />
                      <YAxis
                        stroke="#64748b"
                        fontSize={11}
                        tickFormatter={(v) => formatCompactCurrency(v, finCurrency)}
                      />
                      <Tooltip
                        formatter={(val) => formatCompactCurrency(val, finCurrency)}
                        contentStyle={{
                          background: "rgba(10, 18, 28, 0.96)",
                          border: "1px solid #00ff87",
                          borderRadius: 8,
                          fontSize: 12,
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="revenue" name="Total Revenue" fill="#00ff87" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="netIncome" name="Net Income" fill="#00e5ff" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </Scroll3DMotionBox>
          )}
        </>
      ) : null}

      {/* 4. Full Corporate Financial Statements (Annual & Quarterly) */}
      {stockResult?.financial_statements && (
        <Scroll3DMotionBox glowColor="#00ff87">
          <FinancialStatementsView
            financialStatements={stockResult.financial_statements}
            ticker={ticker}
            currency={currency}
          />
        </Scroll3DMotionBox>
      )}
    </AgentPageShell>
  );
}
