import { motion } from "framer-motion";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  Sparkles,
} from "lucide-react";
import { AGENTS_META, AGENT_BY_ID } from "./agentConfig";

const QUICK_PICKS = {
  NSE: [
    { ticker: "INFY.NS", label: "Infosys" },
    { ticker: "RELIANCE.NS", label: "Reliance" },
    { ticker: "TCS.NS", label: "TCS" },
  ],
  BSE: [
    { ticker: "INFY.BO", label: "Infosys" },
    { ticker: "RELIANCE.BO", label: "Reliance" },
    { ticker: "TCS.BO", label: "TCS" },
  ],
  NASDAQ: [
    { ticker: "AAPL", label: "Apple" },
    { ticker: "NVDA", label: "NVIDIA" },
    { ticker: "MSFT", label: "Microsoft" },
  ],
  NYSE: [
    { ticker: "JPM", label: "JPMorgan" },
    { ticker: "V", label: "Visa" },
    { ticker: "WMT", label: "Walmart" },
  ],
};

/**
 * Shared frame for each dedicated Agent Page:
 * - Back to Dashboard + Prev/Next Agent navigation
 * - Agent identity header with status pill & Re-run trigger
 * - Clean empty state (with quick stock picks) when no stock is loaded yet
 * - Animated loading state while the agent swarm executes
 */
export default function AgentPageShell({
  agentId,
  stockResult,
  agentData,
  agentLoading,
  market,
  onNavigate,
  onRunAnalysis,
  onQuickSearch,
  headerBadge,
  children,
}) {
  const agent = AGENT_BY_ID[agentId] || AGENTS_META[0];
  const Icon = agent.icon;
  const idx = AGENTS_META.findIndex((a) => a.id === agentId);
  const prevAgent = AGENTS_META[(idx - 1 + AGENTS_META.length) % AGENTS_META.length];
  const nextAgent = AGENTS_META[(idx + 1) % AGENTS_META.length];

  const ticker = stockResult?.source_metadata?.ticker;
  const companyName = stockResult?.source_metadata?.company_name;
  const exchange = stockResult?.source_metadata?.exchange || market;
  const currency = stockResult?.source_metadata?.currency;

  return (
    <div className="ws-agent-page">
      {/* Top Hero Banner for this Agent */}
      <div
        className="ws-glass-card ws-agent-page-hero"
        style={{
          borderColor: `${agent.color}40`,
          boxShadow: `0 16px 40px rgba(0, 0, 0, 0.55), 0 0 28px ${agent.color}18`,
        }}
      >
        <div
          className="ws-agent-border-glow"
          style={{
            background: `linear-gradient(90deg, transparent, ${agent.color}, transparent)`,
            opacity: 0.9,
          }}
        />

        {/* Navigation Strip: Back to Dashboard & Adjacent Agent Links */}
        <div className="ws-agent-page-topbar">
          <motion.button
            type="button"
            className="ws-agent-back-btn"
            onClick={() => onNavigate("overview")}
            whileHover={{ x: -3 }}
            whileTap={{ scale: 0.97 }}
          >
            <ArrowLeft size={14} />
            <span>Back to Dashboard</span>
          </motion.button>

          <div className="ws-agent-page-stepper">
            <button
              type="button"
              className="ws-agent-step-btn"
              onClick={() => onNavigate(prevAgent.id)}
              title={`Switch to ${prevAgent.name}`}
            >
              <ChevronLeft size={13} />
              <span>{prevAgent.number} {prevAgent.shortName}</span>
            </button>
            <button
              type="button"
              className="ws-agent-step-btn primary"
              style={{
                borderColor: `${nextAgent.color}66`,
                color: nextAgent.color,
                background: `rgba(${nextAgent.rgb}, 0.1)`,
              }}
              onClick={() => onNavigate(nextAgent.id)}
              title={`Switch to ${nextAgent.name}`}
            >
              <span>{nextAgent.number} {nextAgent.shortName}</span>
              <ChevronRight size={13} />
            </button>
          </div>
        </div>

        {/* Agent Identity + Active Stock + Re-run */}
        <div className="ws-agent-page-identity">
          <div className="ws-agent-page-title-wrap">
            <div
              className="ws-agent-page-icon"
              style={{
                background: `rgba(${agent.rgb}, 0.14)`,
                borderColor: `${agent.color}66`,
                boxShadow: `0 0 22px rgba(${agent.rgb}, 0.25)`,
              }}
            >
              <Icon size={24} color={agent.color} />
            </div>
            <div>
              <div className="ws-agent-page-kicker" style={{ color: agent.color }}>
                {agent.layerName}
              </div>
              <h2 className="ws-agent-page-title">
                {agent.name}
                {ticker && (
                  <span className="ws-agent-page-stock-tag" style={{ color: agent.color }}>
                    — {companyName || ticker} ({ticker})
                  </span>
                )}
              </h2>
              <p className="ws-agent-page-subtitle">
                {agent.role}
                {exchange && ticker ? ` • ${exchange} • ${currency || "USD"}` : ""}
              </p>
            </div>
          </div>

          <div className="ws-agent-page-actions">
            {headerBadge}
            {ticker && onRunAnalysis && (
              <motion.button
                type="button"
                className="ws-btn-outline"
                onClick={onRunAnalysis}
                disabled={agentLoading}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                style={{
                  borderColor: `${agent.color}66`,
                  color: agent.color,
                  background: `rgba(${agent.rgb}, 0.08)`,
                }}
              >
                <RotateCcw size={13} className={agentLoading ? "ws-spin" : ""} />
                <span>{agentLoading ? "Analyzing..." : "Refresh Agent"}</span>
              </motion.button>
            )}
          </div>
        </div>
      </div>

      {/* Empty State when no stock has been searched yet */}
      {!stockResult ? (
        <div
          className="ws-glass-card ws-agent-empty-state"
          style={{ borderColor: `${agent.color}30` }}
        >
          <div
            className="ws-agent-empty-orb"
            style={{
              background: `radial-gradient(circle, rgba(${agent.rgb}, 0.22), transparent 70%)`,
              borderColor: `${agent.color}55`,
            }}
          >
            <Icon size={30} color={agent.color} />
          </div>
          <h3>No Company Selected for {agent.shortName}</h3>
          <p>{agent.standbyDescription}</p>

          <div className="ws-agent-empty-actions">
            <motion.button
              type="button"
              className="ws-btn-primary"
              style={{ width: "auto", padding: "10px 20px" }}
              onClick={() => onNavigate("overview")}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
            >
              <Search size={15} />
              <span>Go to Dashboard Search</span>
            </motion.button>
          </div>

          {onQuickSearch && (
            <div className="ws-agent-quick-picks">
              <span className="ws-suggestion-label">
                <Sparkles size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />
                Or launch {agent.shortName} immediately on ({market}):
              </span>
              <div className="ws-agent-quick-picks-row">
                {(QUICK_PICKS[market] || QUICK_PICKS.NSE).map((item) => (
                  <button
                    key={item.ticker}
                    type="button"
                    className="ws-suggestion-pill"
                    onClick={() => onQuickSearch(item.ticker, market)}
                  >
                    {item.label} ({item.ticker})
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : agentLoading && !agentData ? (
        <div className="ws-glass-card ws-agent-loading-card">
          <div
            className="ws-agent-loading-ring"
            style={{
              borderColor: `rgba(${agent.rgb}, 0.2)`,
              borderTopColor: agent.color,
            }}
          />
          <div className="ws-agent-loading-title" style={{ color: agent.color }}>
            Executing {agent.name}...
          </div>
          <p className="ws-agent-loading-sub">
            Computing autonomous telemetry for {companyName || ticker} ({ticker})
          </p>
        </div>
      ) : (
        children
      )}
    </div>
  );
}
