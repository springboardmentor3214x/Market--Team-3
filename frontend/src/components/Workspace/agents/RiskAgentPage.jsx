import {
  ShieldAlert,
  AlertTriangle,
  ShieldCheck,
  Compass,
  Info,
  AlertCircle,
  Activity,
  TrendingDown,
  Clock,
  Scale,
  CheckCircle2,
} from "lucide-react";
import AgentPageShell from "./AgentPageShell";
import Scroll3DMotionBox from "../Scroll3DMotionBox";
import AnimatedCounter from "../AnimatedCounter";

const getRiskColor = (level) => {
  if (level === "High") return "#ef4444";
  if (level === "Elevated") return "#f59e0b";
  if (level === "Moderate") return "#38bdf8";
  return "#00ff87";
};

export default function RiskAgentPage({
  stockResult,
  riskData,
  agentLoading,
  market,
  onNavigate,
  onRunAnalysis,
  onQuickSearch,
}) {
  const crossConflict = riskData?.cross_agent_divergence || {};
  const conflictsList = crossConflict.conflicts_list || [];
  const scenarios = riskData?.scenarios || {};
  const financialRisks = riskData?.financial_risks || [];
  const sectorRisks = riskData?.sector_risks || [];
  const missingOrOutdated = riskData?.missing_or_outdated_info || [];
  const knownFacts = riskData?.known_facts || [];
  const dataLimitations = riskData?.data_limitations || [];
  const volDetails = riskData?.volatility_details;
  const ddDetails = riskData?.drawdown_details;
  const riskColor = getRiskColor(riskData?.overall_risk_level);
  const currency = riskData?.currency || stockResult?.source_metadata?.currency || "INR";

  const headerBadge = riskData ? (
    <span
      className="ws-count-badge"
      style={{
        color: riskColor,
        borderColor: `${riskColor}55`,
        background: `${riskColor}14`,
        fontWeight: 700,
      }}
    >
      Risk Level: {riskData.overall_risk_level} ({riskData.risk_score}/100)
    </span>
  ) : null;

  return (
    <AgentPageShell
      agentId="risk"
      stockResult={stockResult}
      agentData={riskData}
      agentLoading={agentLoading}
      market={market}
      onNavigate={onNavigate}
      onRunAnalysis={onRunAnalysis}
      onQuickSearch={onQuickSearch}
      headerBadge={headerBadge}
    >
      {riskData && (
        <>
          {/* 1. Risk Summary, Cross-Agent Divergence & Quantitative Metrics */}
          <Scroll3DMotionBox glowColor="#f59e0b">
            <div className="ws-glass-card">
              <div className="ws-card-header">
                <div className="ws-card-title">
                  <ShieldAlert size={16} color="#f59e0b" />
                  <span>Module 6: Multi-Factor Risk & Reliability Audit</span>
                </div>
                <div className="ws-agent-score-pill" style={{ color: riskColor, borderColor: `${riskColor}50` }}>
                  Risk Score: <AnimatedCounter value={Math.round(riskData.risk_score)} /> / 100
                </div>
              </div>

              {riskData.summary_explanation && (
                <div
                  className="ws-agent-callout"
                  style={{
                    borderLeftColor: "#f59e0b",
                    background: "rgba(245, 158, 11, 0.06)",
                    marginBottom: 16,
                  }}
                >
                  <Info size={16} color="#f59e0b" style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <strong style={{ color: "#f59e0b", fontSize: 11, fontFamily: "var(--ws-font-mono)" }}>
                      RISK MANAGEMENT SUMMARY:
                    </strong>
                    <p style={{ margin: "4px 0 0", fontSize: 13, lineHeight: 1.55, color: "#e2e8f0" }}>
                      {riskData.summary_explanation}
                    </p>
                  </div>
                </div>
              )}

              {/* Cross-Agent Conflict Detection Banner */}
              {crossConflict.has_conflict ? (
                <div
                  style={{
                    padding: "14px 18px",
                    borderRadius: 10,
                    background: "rgba(239, 68, 68, 0.1)",
                    border: "1px solid rgba(239, 68, 68, 0.35)",
                    marginBottom: 18,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
                    <AlertTriangle size={18} color="#ef4444" />
                    <strong style={{ color: "#ef4444", fontSize: 14 }}>
                      Conflicting Findings Across Agents: {crossConflict.conflict_type}
                    </strong>
                    <span
                      className="ws-agent-tag"
                      style={{
                        background: "rgba(239, 68, 68, 0.15)",
                        color: "#ef4444",
                        borderColor: "rgba(239, 68, 68, 0.4)",
                      }}
                    >
                      Severity: {crossConflict.severity}
                    </span>
                  </div>
                  {conflictsList.length > 0 ? (
                    <ul className="ws-agent-risk-list" style={{ gap: 8 }}>
                      {conflictsList.map((conflict, idx) => (
                        <li key={idx} style={{ color: "#fecaca" }}>
                          • {conflict}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p style={{ fontSize: 12, color: "var(--ws-text-primary)", margin: 0, lineHeight: 1.5 }}>
                      {crossConflict.description}
                    </p>
                  )}
                </div>
              ) : (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "11px 14px",
                    background: "rgba(0, 255, 135, 0.05)",
                    border: "1px solid rgba(0, 255, 135, 0.25)",
                    borderRadius: 8,
                    marginBottom: 18,
                    color: "#00ff87",
                    fontSize: 12,
                  }}
                >
                  <ShieldCheck size={16} />
                  <span>
                    Cross-Agent Alignment Confirmed: Technical trend, fundamental health, and news sentiment do not exhibit critical contradictions.
                  </span>
                </div>
              )}

              {/* Quantitative Risk Metrics */}
              <div className="ws-stats-grid" style={{ marginBottom: 16 }}>
                <div className="ws-stat-card">
                  <span className="ws-stat-label">Maximum Peak-to-Trough Drawdown</span>
                  <span className="ws-stat-val" style={{ color: "#ef4444" }}>
                    {riskData.maximum_drawdown_pct}%
                  </span>
                </div>
                <div className="ws-stat-card">
                  <span className="ws-stat-label">Annualized Volatility (√252)</span>
                  <span className="ws-stat-val" style={{ color: "#f59e0b" }}>
                    {riskData.historical_volatility_pct}%
                  </span>
                </div>
                {(riskData.daily_volatility_pct != null || volDetails?.daily_volatility_pct != null) && (
                  <div className="ws-stat-card">
                    <span className="ws-stat-label">Daily Return Std Dev</span>
                    <span className="ws-stat-val" style={{ color: "#38bdf8" }}>
                      {riskData.daily_volatility_pct ?? volDetails?.daily_volatility_pct}%
                    </span>
                  </div>
                )}
                {riskData.var_95_daily_pct != null && (
                  <div className="ws-stat-card">
                    <span className="ws-stat-label">Daily Value-at-Risk (95% VaR)</span>
                    <span className="ws-stat-val">±{riskData.var_95_daily_pct}%</span>
                  </div>
                )}
              </div>

              {/* Volatility & Drawdown Detailed Interpretations */}
              {(volDetails || ddDetails) && (
                <div className="ws-agent-two-col">
                  {volDetails && (
                    <div className="ws-agent-subpanel">
                      <h5 style={{ color: "#f59e0b" }}>
                        <Activity size={13} /> Historical Volatility ({volDetails.volatility_level})
                      </h5>
                      <p>{volDetails.interpretation}</p>
                    </div>
                  )}
                  {ddDetails && (
                    <div className="ws-agent-subpanel">
                      <h5 style={{ color: "#ef4444" }}>
                        <TrendingDown size={13} /> Peak-to-Trough Drawdown
                        {ddDetails.peak_price != null && ddDetails.trough_price != null
                          ? ` (${currency} ${ddDetails.peak_price} → ${ddDetails.trough_price})`
                          : ""}
                      </h5>
                      <p>{ddDetails.interpretation}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </Scroll3DMotionBox>

          {/* 2. Balance-Sheet & Sector Risk Factors */}
          <Scroll3DMotionBox glowColor="#f59e0b">
            <div className="ws-glass-card">
              <div className="ws-card-header">
                <div className="ws-card-title">
                  <AlertCircle size={16} color="#f59e0b" />
                  <span>Financial & Sector-Related Risk Assessment</span>
                </div>
                {riskData.sector && (
                  <span className="ws-count-badge">Sector: {riskData.sector}</span>
                )}
              </div>

              <div className="ws-agent-two-col">
                <div className="ws-agent-subpanel">
                  <h5 style={{ color: "#00e5ff" }}>Identified Financial Risks</h5>
                  <ul className="ws-agent-risk-list">
                    {financialRisks.map((r, i) => (
                      <li key={i}>• {r}</li>
                    ))}
                  </ul>
                </div>

                <div className="ws-agent-subpanel">
                  <h5 style={{ color: "#00ff87" }}>Sector, Regulatory & Macro Risks</h5>
                  <ul className="ws-agent-risk-list">
                    {sectorRisks.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </Scroll3DMotionBox>

          {/* 3. Alternative Hypothetical Scenarios */}
          <Scroll3DMotionBox glowColor="#f59e0b">
            <div className="ws-glass-card">
              <div className="ws-card-header">
                <div className="ws-card-title">
                  <Compass size={16} color="#f59e0b" />
                  <span>Alternative Hypothetical Scenarios</span>
                </div>
                <span className="ws-count-badge">Non-Predictive Modeling</span>
              </div>

              <div className="ws-agent-scenarios-grid">
                <div className="ws-scenario-card bull">
                  <span className="ws-scenario-tag">Scenario 1 — Positive</span>
                  <p>{scenarios.bull_case}</p>
                </div>
                <div className="ws-scenario-card base">
                  <span className="ws-scenario-tag">Scenario 2 — Uncertain / Mixed</span>
                  <p>{scenarios.base_case}</p>
                </div>
                <div className="ws-scenario-card bear">
                  <span className="ws-scenario-tag">Scenario 3 — Negative</span>
                  <p>{scenarios.bear_case}</p>
                </div>
              </div>

              {scenarios.disclaimer && (
                <p style={{ margin: "12px 0 0", fontSize: 11, color: "var(--ws-text-muted)", fontStyle: "italic" }}>
                  {scenarios.disclaimer}
                </p>
              )}
            </div>
          </Scroll3DMotionBox>

          {/* 4. Missing / Outdated Data Audit, Known Facts & Limitations */}
          <Scroll3DMotionBox glowColor="#f59e0b">
            <div className="ws-glass-card">
              <div className="ws-card-header">
                <div className="ws-card-title">
                  <Clock size={16} color="#f59e0b" />
                  <span>Data Completeness, Known Facts & Uncertainty Audit</span>
                </div>
                <span className="ws-count-badge">
                  {missingOrOutdated.length} Data Notice(s)
                </span>
              </div>

              <div className="ws-agent-two-col" style={{ marginBottom: missingOrOutdated.length > 0 ? 14 : 0 }}>
                <div className="ws-agent-subpanel">
                  <h5 style={{ color: "#00ff87" }}>
                    <CheckCircle2 size={13} /> Established / Known Evidence
                  </h5>
                  <ul className="ws-agent-risk-list">
                    {(knownFacts.length > 0
                      ? knownFacts
                      : [`Historical volatility (${riskData.historical_volatility_pct}%) and max drawdown (${riskData.maximum_drawdown_pct}%) computed directly from market prices.`]
                    ).map((fact, idx) => (
                      <li key={idx}>• {fact}</li>
                    ))}
                  </ul>
                </div>

                <div className="ws-agent-subpanel">
                  <h5 style={{ color: "#f59e0b" }}>
                    <AlertTriangle size={13} /> Uncertainties & Limitations
                  </h5>
                  <ul className="ws-agent-risk-list">
                    {dataLimitations.map((lim, idx) => (
                      <li key={idx}>• {lim}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {missingOrOutdated.length > 0 && (
                <div className="ws-agent-missing-note" style={{ flexDirection: "column", alignItems: "flex-start", gap: 6 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700 }}>
                    <AlertCircle size={14} color="#f59e0b" />
                    <span>Missing or Outdated Information Detected:</span>
                  </div>
                  <ul className="ws-agent-risk-list" style={{ color: "#fde68a", paddingLeft: 4 }}>
                    {missingOrOutdated.map((item, idx) => (
                      <li key={idx}>• {item}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div
                style={{
                  marginTop: 14,
                  padding: "10px 14px",
                  borderRadius: 8,
                  background: "rgba(15, 23, 42, 0.5)",
                  border: "1px solid rgba(255, 255, 255, 0.05)",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 11,
                  color: "var(--ws-text-muted)",
                }}
              >
                <Scale size={14} color="#94a3b8" style={{ flexShrink: 0 }} />
                <span>
                  {riskData.disclaimer ||
                    "Risk assessment is intended to explain potential risks, conflicting evidence, and data limitations. It does not predict future stock prices or provide guaranteed investment recommendations."}
                </span>
              </div>
            </div>
          </Scroll3DMotionBox>
        </>
      )}
    </AgentPageShell>
  );
}
