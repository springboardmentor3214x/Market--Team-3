import {
  ShieldAlert,
  AlertTriangle,
  ShieldCheck,
  Compass,
  Info,
  AlertCircle,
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
  const scenarios = riskData?.scenarios || {};
  const financialRisks = riskData?.financial_risks || [];
  const sectorRisks = riskData?.sector_risks || [];
  const dataLimitations = riskData?.data_limitations || [];
  const riskColor = getRiskColor(riskData?.overall_risk_level);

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
                  <span>Multi-Factor Risk & Volatility Audit</span>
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

              {/* Cross-Agent Divergence Alert Banner */}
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
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4, flexWrap: "wrap" }}>
                    <AlertTriangle size={18} color="#ef4444" />
                    <strong style={{ color: "#ef4444", fontSize: 14 }}>
                      Cross-Agent Divergence Detected: {crossConflict.conflict_type}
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
                  <p style={{ fontSize: 12, color: "var(--ws-text-primary)", margin: 0, lineHeight: 1.5 }}>
                    {crossConflict.description}
                  </p>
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
                    Cross-Agent Alignment Confirmed: Technical trend, fundamental health, and news sentiment are mutually consistent.
                  </span>
                </div>
              )}

              {/* Quantitative Risk Metrics */}
              <div className="ws-stats-grid">
                <div className="ws-stat-card">
                  <span className="ws-stat-label">Maximum Peak-to-Trough Drawdown</span>
                  <span className="ws-stat-val" style={{ color: "#ef4444" }}>
                    {riskData.maximum_drawdown_pct}%
                  </span>
                </div>
                <div className="ws-stat-card">
                  <span className="ws-stat-label">Annualized Volatility</span>
                  <span className="ws-stat-val" style={{ color: "#f59e0b" }}>
                    {riskData.historical_volatility_pct}%
                  </span>
                </div>
                {riskData.var_95_daily_pct != null && (
                  <div className="ws-stat-card">
                    <span className="ws-stat-label">Daily Value-at-Risk (95% VaR)</span>
                    <span className="ws-stat-val">±{riskData.var_95_daily_pct}%</span>
                  </div>
                )}
                <div className="ws-stat-card">
                  <span className="ws-stat-label">Composite Risk Classification</span>
                  <span className="ws-stat-val" style={{ color: riskColor }}>
                    {riskData.overall_risk_level}
                  </span>
                </div>
              </div>
            </div>
          </Scroll3DMotionBox>

          {/* 2. Balance-Sheet & Sector Risk Factors */}
          <Scroll3DMotionBox glowColor="#f59e0b">
            <div className="ws-glass-card">
              <div className="ws-card-header">
                <div className="ws-card-title">
                  <AlertCircle size={16} color="#f59e0b" />
                  <span>Structural Financial & Industry Risk Breakdown</span>
                </div>
              </div>

              <div className="ws-agent-two-col">
                <div className="ws-agent-subpanel">
                  <h5 style={{ color: "#00e5ff" }}>Identified Balance-Sheet Risks</h5>
                  <ul className="ws-agent-risk-list">
                    {financialRisks.map((r, i) => (
                      <li key={i}>• {r}</li>
                    ))}
                  </ul>
                </div>

                <div className="ws-agent-subpanel">
                  <h5 style={{ color: "#00ff87" }}>Macro & Industry Factors</h5>
                  <ul className="ws-agent-risk-list">
                    {sectorRisks.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </Scroll3DMotionBox>

          {/* 3. Alternative Market Scenarios & Catalyst Modeling */}
          <Scroll3DMotionBox glowColor="#f59e0b">
            <div className="ws-glass-card">
              <div className="ws-card-header">
                <div className="ws-card-title">
                  <Compass size={16} color="#f59e0b" />
                  <span>Alternative Market Scenarios & Catalyst Modeling</span>
                </div>
              </div>

              <div className="ws-agent-scenarios-grid">
                <div className="ws-scenario-card bull">
                  <span className="ws-scenario-tag">Bull Case</span>
                  <p>{scenarios.bull_case}</p>
                </div>
                <div className="ws-scenario-card base">
                  <span className="ws-scenario-tag">Base Case</span>
                  <p>{scenarios.base_case}</p>
                </div>
                <div className="ws-scenario-card bear">
                  <span className="ws-scenario-tag">Bear Case</span>
                  <p>{scenarios.bear_case}</p>
                </div>
              </div>

              {dataLimitations.length > 0 && (
                <div className="ws-agent-missing-note" style={{ marginTop: 16 }}>
                  <AlertCircle size={14} color="#f59e0b" style={{ flexShrink: 0 }} />
                  <span>
                    Data limitations considered: <strong>{dataLimitations.join(" • ")}</strong>
                  </span>
                </div>
              )}
            </div>
          </Scroll3DMotionBox>
        </>
      )}
    </AgentPageShell>
  );
}
