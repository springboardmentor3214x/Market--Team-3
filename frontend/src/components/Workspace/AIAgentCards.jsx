import { motion } from "framer-motion";
import {
  Cpu,
  AlertTriangle,
  RotateCcw,
  ArrowUpRight,
} from "lucide-react";
import TiltCard from "./TiltCard";
import { AGENTS_META } from "./agents/agentConfig";
import { enrichFundamentalData } from "./agents/fundamentalFallback";

export default function AIAgentCards({
  agentAnalysis = null,
  agentLoading = false,
  onRunAnalysis,
  onOpenAgentPage = () => {},
  hasStock = false,
  stockResult = null,
}) {
  const fundamental = agentAnalysis?.fundamental
    ? enrichFundamentalData(agentAnalysis.fundamental, stockResult)
    : null;
  const technical = agentAnalysis?.technical;
  const news = agentAnalysis?.news;
  const risk = agentAnalysis?.risk;

  const getAgentCardState = (id) => {
    if (id === "fundamental") {
      return {
        description: fundamental
          ? fundamental.summary_explanation
          : AGENTS_META[0].standbyDescription,
        status: fundamental ? "Analyzed" : agentLoading ? "Analyzing..." : "Standby",
        statusDetail: fundamental
          ? `Rating: ${fundamental.rating} (${fundamental.overall_fundamental_score}/100)`
          : "Click to open agent page",
        chips: fundamental
          ? [
              fundamental.ratios?.pe_ratio != null ? `P/E: ${fundamental.ratios.pe_ratio}x` : null,
              fundamental.ratios?.roe != null ? `ROE: ${fundamental.ratios.roe}%` : null,
              fundamental.ratios?.operating_margin != null
                ? `Op Margin: ${fundamental.ratios.operating_margin}%`
                : null,
            ].filter(Boolean)
          : AGENTS_META[0].capabilities,
      };
    }

    if (id === "technical") {
      return {
        description: technical
          ? technical.signal_summary
          : AGENTS_META[1].standbyDescription,
        status: technical ? "Analyzed" : agentLoading ? "Analyzing..." : "Standby",
        statusDetail: technical
          ? `Trend: ${technical.indicators_summary?.primary_trend}`
          : "Click to open agent page",
        chips: technical
          ? [
              technical.indicators_summary?.sma_20
                ? `20-SMA: ${technical.indicators_summary.sma_20.toFixed(2)}`
                : null,
              technical.indicators_summary?.rsi_14 != null
                ? `RSI-14: ${technical.indicators_summary.rsi_14.toFixed(1)}`
                : null,
              technical.indicators_summary?.macd_condition
                ? `MACD: ${technical.indicators_summary.macd_condition}`
                : null,
            ].filter(Boolean)
          : AGENTS_META[1].capabilities,
      };
    }

    if (id === "sentiment") {
      return {
        description: news
          ? news.summary_explanation
          : AGENTS_META[2].standbyDescription,
        status: news ? "Analyzed" : agentLoading ? "Analyzing..." : "Standby",
        statusDetail: news
          ? `Sentiment: ${news.overall_sentiment_label} (${news.total_articles_analyzed} articles)`
          : "Click to open agent page",
        chips: news
          ? [
              `Mood: ${news.overall_sentiment_label}`,
              `Articles: ${news.total_articles_analyzed}`,
              news.official_announcements_count
                ? `${news.official_announcements_count} Official`
                : null,
              news.conflicting_reports_flag ? "Conflicting Reports" : "Consistent Feeds",
            ].filter(Boolean)
          : AGENTS_META[2].capabilities,
      };
    }

    return {
      description: risk
        ? risk.summary_explanation
        : AGENTS_META[3].standbyDescription,
      status: risk ? "Analyzed" : agentLoading ? "Analyzing..." : "Standby",
      statusDetail: risk
        ? `Risk: ${risk.overall_risk_level} (${risk.risk_score}/100)`
        : "Click to open agent page",
      chips: risk
        ? [
            `Max Drawdown: ${risk.maximum_drawdown_pct}%`,
            `Risk: ${risk.overall_risk_level}`,
            risk.cross_agent_divergence?.has_conflict ? "Conflict Alert" : "Agents Aligned",
          ]
        : AGENTS_META[3].capabilities,
    };
  };

  return (
    <div className="ws-agents-section">
      {/* Header bar */}
      <div className="ws-card-header" style={{ marginBottom: 14 }}>
        <div className="ws-card-title">
          <Cpu size={16} className="ws-card-title-icon" />
          <span>Select an AI Agent Workspace</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {hasStock && onRunAnalysis && (
            <motion.button
              type="button"
              className="ws-btn-outline"
              onClick={() => onRunAnalysis()}
              disabled={agentLoading}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              style={{ padding: "6px 14px", fontSize: 11, height: "auto" }}
            >
              <RotateCcw size={12} className={agentLoading ? "ws-spin" : ""} />
              <span>{agentLoading ? "Executing Swarm..." : "Refresh All 4 Agents"}</span>
            </motion.button>
          )}

          <div className="ws-agents-header-badge">
            <span className="ws-live-pulse" />
            <span>{agentAnalysis ? "4 Agents Ready" : "4 Dedicated Workspaces"}</span>
          </div>
        </div>
      </div>

      {/* Cross-Agent Conflict Alert Banner (If detected by Risk Agent) */}
      {risk?.cross_agent_divergence?.has_conflict && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="ws-glass-card"
          onClick={() => onOpenAgentPage("risk")}
          style={{
            marginBottom: 16,
            borderColor: "rgba(239, 68, 68, 0.4)",
            background: "rgba(239, 68, 68, 0.08)",
            padding: "12px 18px",
            cursor: "pointer",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <AlertTriangle size={18} color="#ef4444" />
              <strong style={{ color: "#ef4444", fontSize: 13 }}>
                Risk Agent Alert: {risk.cross_agent_divergence.conflict_type}
              </strong>
            </div>
            <span style={{ fontSize: 11, color: "#fca5a5", fontFamily: "var(--ws-font-mono)" }}>
              Inspect in Risk Agent →
            </span>
          </div>
          <p style={{ margin: "4px 0 0 26px", fontSize: 12, color: "var(--ws-text-primary)" }}>
            {risk.cross_agent_divergence.description}
          </p>
        </motion.div>
      )}

      {/* 4 Interactive Agent Portal Cards */}
      <div className="ws-agents-grid">
        {AGENTS_META.map((agent, index) => {
          const IconComponent = agent.icon;
          const cardState = getAgentCardState(agent.id);
          const isAnalyzed = cardState.status === "Analyzed";

          return (
            <motion.div
              key={agent.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: index * 0.06, ease: "easeOut" }}
              onClick={() => onOpenAgentPage(agent.id)}
              style={{ cursor: "pointer", position: "relative" }}
            >
              <TiltCard
                className="ws-glass-card ws-agent-card ws-agent-animated-card ws-agent-portal-card"
                maxTilt={9}
                glareColor={`rgba(${agent.rgb}, 0.24)`}
                style={{
                  border: isAnalyzed
                    ? `1px solid ${agent.color}55`
                    : "1px solid rgba(255, 255, 255, 0.09)",
                  boxShadow: isAnalyzed
                    ? `0 12px 32px rgba(0, 0, 0, 0.55), 0 0 20px ${agent.color}20`
                    : "0 8px 24px rgba(0, 0, 0, 0.35)",
                }}
              >
                {/* Border glow beam */}
                <div
                  className="ws-agent-border-glow"
                  style={{
                    background: `linear-gradient(90deg, transparent, ${agent.color}, transparent)`,
                    opacity: isAnalyzed ? 0.9 : 0.45,
                  }}
                />

                <div className="ws-agent-top">
                  <div
                    className="ws-agent-icon-box"
                    style={{
                      background: `rgba(${agent.rgb}, 0.14)`,
                      borderColor: `${agent.color}55`,
                      transform: "translateZ(20px)",
                      boxShadow: `0 0 14px rgba(${agent.rgb}, 0.2)`,
                    }}
                  >
                    <IconComponent
                      size={20}
                      color={agent.color}
                      className={agentLoading ? "ws-agent-pulse-icon" : ""}
                    />
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span
                      className="ws-agent-tag"
                      style={{
                        transform: "translateZ(15px)",
                        color: agent.color,
                        borderColor: `${agent.color}45`,
                        background: `rgba(${agent.rgb}, 0.1)`,
                      }}
                    >
                      {agent.number} // {isAnalyzed ? "Ready" : agent.tag}
                    </span>
                    <span
                      className="ws-agent-enter-pill"
                      style={{
                        color: agent.color,
                        borderColor: `${agent.color}45`,
                      }}
                    >
                      Open <ArrowUpRight size={12} />
                    </span>
                  </div>
                </div>

                <h4 className="ws-agent-name" style={{ transform: "translateZ(18px)" }}>
                  {agent.name}
                </h4>
                <div
                  className="ws-agent-role"
                  style={{ transform: "translateZ(12px)", color: agent.color }}
                >
                  {agent.role}
                </div>
                <p className="ws-agent-desc">{cardState.description}</p>

                {/* Metrics / Capabilities Chips */}
                {cardState.chips.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
                    {cardState.chips.map((chip, cIdx) => (
                      <span
                        key={cIdx}
                        style={{
                          fontSize: 10,
                          fontFamily: "var(--ws-font-mono)",
                          padding: "3px 8px",
                          borderRadius: 4,
                          background: `rgba(${agent.rgb}, 0.08)`,
                          border: `1px solid rgba(${agent.rgb}, 0.25)`,
                          color: "var(--ws-text-primary)",
                        }}
                      >
                        {chip}
                      </span>
                    ))}
                  </div>
                )}

                {/* Status Bar */}
                <div className="ws-agent-status-bar" style={{ transform: "translateZ(14px)" }}>
                  <div className="ws-agent-status-left">
                    <div className="ws-agent-radar-box">
                      <span
                        className="ws-agent-radar-ping"
                        style={{ borderColor: agent.color }}
                      />
                      <span
                        className="ws-agent-idle-dot"
                        style={{
                          backgroundColor: agent.color,
                          boxShadow: `0 0 8px ${agent.color}`,
                        }}
                      />
                    </div>
                    <span className="ws-agent-status-text" style={{ color: agent.color }}>
                      {cardState.status}
                    </span>
                  </div>

                  <span className="ws-agent-status-detail">{cardState.statusDetail}</span>
                </div>
              </TiltCard>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
