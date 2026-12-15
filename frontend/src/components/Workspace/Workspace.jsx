import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import WorkspaceScene3D from "./WorkspaceScene3D";
import StockSearchBar from "./StockSearchBar";
import AIAgentCards from "./AIAgentCards";
import AnimatedCounter from "./AnimatedCounter";
import CustomSelect from "./CustomSelect";
import { AGENTS_META, AGENT_BY_ID } from "./agents/agentConfig";
import FundamentalAgentPage from "./agents/FundamentalAgentPage";
import TechnicalAgentPage from "./agents/TechnicalAgentPage";
import NewsSentimentAgentPage from "./agents/NewsSentimentAgentPage";
import RiskAgentPage from "./agents/RiskAgentPage";
import ResearchReportPage from "./ResearchReportPage";
import {
  Cpu,
  Bookmark,
  History,
  Globe,
  LogOut,
  ShieldCheck,
  CheckCircle,
  ExternalLink,
  Trash2,
  Check,
  LayoutGrid,
  ChevronDown,
  ChevronUp,
  FileText,
} from "lucide-react";
import "./Workspace.css";

const PAGE_ORDER = ["overview", "fundamental", "technical", "sentiment", "risk", "report"];

const pageTransitionVariants = {
  enter: (direction) => ({
    opacity: 0,
    x: direction === 0 ? 0 : direction > 0 ? 55 : -55,
    y: direction === 0 ? 16 : 6,
    rotateY: direction === 0 ? 0 : direction > 0 ? 10 : -10,
    rotateX: 2.5,
    scale: 0.96,
  }),
  center: {
    opacity: 1,
    x: 0,
    y: 0,
    rotateY: 0,
    rotateX: 0,
    scale: 1,
    transition: {
      duration: 0.45,
      ease: [0.22, 1, 0.36, 1],
    },
  },
  exit: (direction) => ({
    opacity: 0,
    x: direction === 0 ? 0 : direction > 0 ? -45 : 45,
    y: -6,
    rotateY: direction === 0 ? 0 : direction > 0 ? -8 : 8,
    rotateX: -2,
    scale: 0.97,
    transition: {
      duration: 0.25,
      ease: [0.4, 0, 1, 1],
    },
  }),
};

export default function Workspace({
  userEmail,
  onLogout,
  onVerifySession,
  market,
  setMarket,
  period,
  setPeriod,
  onPreferenceSave,
  watchlist,
  history,
  searchQuery,
  setSearchQuery,
  onStockSearch,
  loading,
  stockResult,
  searchError,
  onAddToWatchlist,
  onRemoveFromWatchlist,
  agentAnalysis,
  agentLoading,
  onRunAgentAnalysis,
  chartLoading = false,
  onFastPeriodChange,
}) {
  const [descExpanded, setDescExpanded] = useState(false);
  const [auditExpanded, setAuditExpanded] = useState(false);
  const [activePage, setActivePage] = useState("overview"); // 'overview' | 'fundamental' | 'technical' | 'sentiment' | 'risk'
  const [navDirection, setNavDirection] = useState(1);

  const navigateToPage = (targetPage) => {
    if (onVerifySession && !onVerifySession()) {
      return;
    }
    if (targetPage === activePage) return;
    const currentIdx = PAGE_ORDER.indexOf(activePage);
    const nextIdx = PAGE_ORDER.indexOf(targetPage);
    setNavDirection(nextIdx >= currentIdx ? 1 : -1);
    setActivePage(targetPage);

    if (window.lenis) {
      window.lenis.scrollTo(0, { duration: 0.45 });
      setTimeout(() => window.lenis?.resize?.(), 520);
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const currentTicker = stockResult?.source_metadata?.ticker;
  const isSavedInWatchlist = watchlist?.some(
    (item) =>
      item.ticker_symbol?.toUpperCase() === currentTicker?.toUpperCase() ||
      item.ticker_symbol?.split(".")[0]?.toUpperCase() === currentTicker?.split(".")[0]?.toUpperCase()
  );

  const formatDescription = (text, expanded) => {
    if (!text) return "";
    if (expanded || text.length <= 350) return text;
    const cut = text.lastIndexOf(" ", 350);
    return (cut > 0 ? text.slice(0, cut) : text.slice(0, 350)) + "...";
  };

  const handlePeriodChange = (newPeriod) => {
    setPeriod(newPeriod);
    if (onFastPeriodChange) {
      onFastPeriodChange(newPeriod);
    } else if (stockResult?.source_metadata?.ticker) {
      onStockSearch(
        null,
        stockResult.source_metadata.ticker,
        stockResult.source_metadata.exchange,
        newPeriod
      );
    }
  };

  const handleQuickStockTrigger = (ticker, exch) => {
    setSearchQuery(ticker);
    onStockSearch(null, ticker, exch);
  };

  const formatMarketCap = (marketCap, currency) => {
    if (!marketCap) return "Not Available";
    const num = Number(marketCap);
    if (currency === "INR") {
      const crores = num / 1e7;
      return `₹ ${crores.toLocaleString(undefined, { maximumFractionDigits: 2 })} Cr`;
    }
    if (num >= 1e12) return `$ ${(num / 1e12).toFixed(2)} T`;
    if (num >= 1e9) return `$ ${(num / 1e9).toFixed(2)} B`;
    return `$ ${(num / 1e6).toFixed(2)} M`;
  };

  const activeMeta = AGENT_BY_ID[activePage];
  const activeAccent = activeMeta?.color || "#00ff87";

  return (
    <div className="workspace-root">
      {/* 1. Immersive 3D Interactive WebGL Scene */}
      <WorkspaceScene3D activeAgentId={activePage} />

      {/* 2. Ambient Radiance & Cyber Grid Overlay */}
      <div className="workspace-ambient">
        <div className="ws-glow ws-glow-top" />
        <div className="ws-glow ws-glow-center" />
        <div className="ws-glow ws-glow-bottom" />
        <div className="ws-glow ws-glow-deep" />
        <div className="ws-grid-overlay" />
      </div>

      {/* 3. Foreground Content */}
      <div className="workspace-content">
        {/* Top Navigation Bar */}
        <motion.nav
          className="workspace-navbar"
          initial={{ y: -30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        >
          <div
            className="ws-nav-brand"
            onClick={() => navigateToPage("overview")}
            style={{ cursor: "pointer" }}
            title="Return to Dashboard Overview"
          >
            <div className="ws-brand-icon-box">
              <Cpu size={20} color="#00ff87" />
            </div>
            <div className="ws-brand-text">
              <span className="ws-brand-title">MARKET INTELLIGENCE AI</span>
              <span className="ws-brand-subtitle">
                MULTI-AGENT RESEARCH ENGINE
              </span>
            </div>
            <div className="ws-status-badge">
              <span className="ws-live-pulse" />
              <span>v2.4 ONLINE</span>
            </div>
          </div>

          <div className="ws-nav-actions">
            <div className="ws-user-pill">
              <div className="ws-user-avatar">
                {userEmail ? userEmail.charAt(0).toUpperCase() : "A"}
              </div>
              <span className="ws-user-email">{userEmail}</span>
            </div>
            <motion.button
              className="ws-btn-logout"
              onClick={onLogout}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
            >
              <LogOut size={14} />
              <span>Logout</span>
            </motion.button>
          </div>
        </motion.nav>

        {/* Workspace Main Grid */}
        <main className="workspace-main">
          {/* =================================================================
              LEFT SIDEBAR: MODULE 1 (Preferences, Watchlist, Research History)
              ================================================================= */}
          <motion.aside
            className="workspace-sidebar"
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.7, delay: 0.1, ease: "easeOut" }}
          >
            {/* 1. User Preferences Card */}
            <div className="ws-glass-card">
              <div className="ws-card-header">
                <div className="ws-card-title">
                  <Globe size={16} className="ws-card-title-icon" />
                  <span>User Preferences</span>
                </div>
              </div>

              <div className="ws-form-group">
                <label className="ws-form-label">Default Target Market</label>
                <CustomSelect
                  value={market}
                  onChange={(val) => setMarket(val)}
                  options={[
                    { value: "NSE", label: "NSE (India - INR)", sublabel: "National Stock Exchange of India" },
                    { value: "BSE", label: "BSE (India - INR)", sublabel: "Bombay Stock Exchange" },
                    { value: "NYSE", label: "NYSE (US - USD)", sublabel: "New York Stock Exchange" },
                    { value: "NASDAQ", label: "NASDAQ (US - USD)", sublabel: "National Association of Securities Dealers" },
                  ]}
                />
              </div>

              <div className="ws-form-group">
                <label className="ws-form-label">Analysis Period</label>
                <CustomSelect
                  value={period}
                  onChange={(val) => handlePeriodChange(val)}
                  options={[
                    { value: "1mo", label: "1 Month", sublabel: "Short-term swing analysis" },
                    { value: "3mo", label: "3 Months", sublabel: "Quarterly performance trend" },
                    { value: "6mo", label: "6 Months", sublabel: "Standard semi-annual view" },
                    { value: "1y", label: "1 Year", sublabel: "Annual historical pattern" },
                    { value: "5y", label: "5 Years", sublabel: "Macro cyclical long-term" },
                  ]}
                />
              </div>

              <motion.button
                className="ws-btn-primary"
                onClick={onPreferenceSave}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                <CheckCircle size={15} />
                <span>Save Default Preferences</span>
              </motion.button>
            </div>

            {/* 2. Saved Watchlist Card */}
            <div className="ws-glass-card">
              <div className="ws-card-header">
                <div className="ws-card-title">
                  <Bookmark size={16} className="ws-card-title-icon" />
                  <span>Saved Watchlist</span>
                </div>
                <span className="ws-count-badge">{watchlist.length}</span>
              </div>

              {watchlist.length === 0 ? (
                <div className="ws-empty-text">
                  <p>No stocks saved to watchlist yet.</p>
                  <span style={{ fontSize: "11px", color: "var(--ws-text-muted)" }}>
                    Search a company and click "+ Add to Watchlist"
                  </span>
                </div>
              ) : (
                <div className="ws-list-container">
                  {watchlist.map((item) => (
                    <motion.div
                      key={item.id}
                      className="ws-list-item"
                      onClick={() => handleQuickStockTrigger(item.ticker_symbol, item.exchange)}
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.98 }}
                    >
                      <div className="ws-list-left">
                        <div className="ws-list-dot" />
                        <span className="ws-list-name">{item.company_name}</span>
                      </div>
                      <div className="ws-list-right">
                        <span className="ws-list-ticker">{item.ticker_symbol}</span>
                        <button
                          type="button"
                          className="ws-watchlist-del-btn"
                          title="Remove from favorites"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onRemoveFromWatchlist) {
                              onRemoveFromWatchlist(item.id, item.ticker_symbol);
                            }
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>

            {/* 3. Recent Research History Card */}
            {(() => {
              const uniqueHistory = [];
              const seenTickers = new Set();
              for (const h of history || []) {
                const key = (h.ticker_symbol || h.company_name || "").toUpperCase();
                if (!seenTickers.has(key)) {
                  seenTickers.add(key);
                  uniqueHistory.push(h);
                }
              }
              return (
                <div className="ws-glass-card">
                  <div className="ws-card-header">
                    <div className="ws-card-title">
                      <History size={16} className="ws-card-title-icon" />
                      <span>Research History</span>
                    </div>
                    <span className="ws-count-badge">{uniqueHistory.length}</span>
                  </div>

                  {uniqueHistory.length === 0 ? (
                    <div className="ws-empty-text">
                      <p>No recent searches recorded.</p>
                    </div>
                  ) : (
                    <div className="ws-list-container">
                      {uniqueHistory.slice(0, 7).map((h) => (
                        <motion.div
                          key={h.id}
                          className="ws-list-item"
                          onClick={() => handleQuickStockTrigger(h.ticker_symbol, h.exchange)}
                          whileHover={{ scale: 1.01 }}
                          whileTap={{ scale: 0.98 }}
                        >
                          <div className="ws-list-left">
                            <span className="ws-list-name">{h.company_name}</span>
                          </div>
                          <span className="ws-list-ticker">{h.ticker_symbol}</span>
                        </motion.div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </motion.aside>

          {/* =================================================================
              RIGHT MAIN AREA: PERSISTENT AGENT NAVIGATION + 3D PAGE STAGE
              ================================================================= */}
          <motion.div
            className="workspace-body"
            initial={{ opacity: 0, y: 25 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2, ease: "easeOut" }}
          >
            {/* Persistent Agent Navigation Dock */}
            <div
              className="ws-page-nav-dock"
              style={{ borderColor: `${activeAccent}35` }}
            >
              <div className="ws-page-nav-tabs">
                <button
                  type="button"
                  onClick={() => navigateToPage("overview")}
                  className={`ws-page-nav-tab ${activePage === "overview" ? "active" : ""}`}
                >
                  {activePage === "overview" && (
                    <motion.span
                      layoutId="wsActiveDockPill"
                      className="ws-page-nav-active-bg"
                      style={{
                        background: "rgba(0, 255, 135, 0.16)",
                        borderColor: "rgba(0, 255, 135, 0.55)",
                        boxShadow: "0 0 18px rgba(0, 255, 135, 0.22)",
                      }}
                      transition={{ type: "spring", stiffness: 360, damping: 28 }}
                    />
                  )}
                  <LayoutGrid size={14} />
                  <span>Overview</span>
                </button>

                {AGENTS_META.map((agent) => {
                  const Icon = agent.icon;
                  const isActive = activePage === agent.id;
                  return (
                    <button
                      key={agent.id}
                      type="button"
                      onClick={() => navigateToPage(agent.id)}
                      className={`ws-page-nav-tab ${isActive ? "active" : ""}`}
                      style={{ color: isActive ? agent.color : undefined }}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="wsActiveDockPill"
                          className="ws-page-nav-active-bg"
                          style={{
                            background: `rgba(${agent.rgb}, 0.16)`,
                            borderColor: `${agent.color}99`,
                            boxShadow: `0 0 18px rgba(${agent.rgb}, 0.25)`,
                          }}
                          transition={{ type: "spring", stiffness: 360, damping: 28 }}
                        />
                      )}
                      <Icon size={13} color={isActive ? agent.color : "#94a3b8"} />
                      <span>
                        {agent.number} {agent.shortName}
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => navigateToPage("report")}
                  className={`ws-page-nav-tab ${activePage === "report" ? "active" : ""}`}
                  style={{ color: activePage === "report" ? "#a78bfa" : undefined }}
                >
                  {activePage === "report" && (
                    <motion.span
                      layoutId="wsActiveDockPill"
                      className="ws-page-nav-active-bg"
                      style={{
                        background: "rgba(167, 139, 250, 0.16)",
                        borderColor: "rgba(167, 139, 250, 0.55)",
                        boxShadow: "0 0 18px rgba(167, 139, 250, 0.25)",
                      }}
                      transition={{ type: "spring", stiffness: 360, damping: 28 }}
                    />
                  )}
                  <FileText size={13} color={activePage === "report" ? "#a78bfa" : "#94a3b8"} />
                  <span>Report & History</span>
                </button>
              </div>

              {stockResult?.source_metadata?.ticker && (
                <div
                  className="ws-dock-stock-pill"
                  onClick={() => navigateToPage("overview")}
                  title="Active researched company (click for Overview)"
                >
                  <span className="ws-live-pulse" />
                  <strong>{stockResult.source_metadata.ticker}</strong>
                  <span className="ws-dock-stock-exch">
                    {stockResult.source_metadata.exchange}
                  </span>
                </div>
              )}
            </div>

            {/* 3D Perspective Stage for Smooth Page Transitions */}
            <div className="ws-3d-page-stage">
              <AnimatePresence mode="wait" custom={navDirection}>
                {activePage === "overview" && (
                  <motion.div
                    key="page-overview"
                    custom={navDirection}
                    variants={pageTransitionVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="ws-3d-page-layer"
                  >
                    {/* 1. Stock Search Bar */}
                    <StockSearchBar
                      searchQuery={searchQuery}
                      setSearchQuery={setSearchQuery}
                      onSearch={onStockSearch}
                      loading={loading}
                      market={market}
                      setMarket={setMarket}
                      searchError={searchError}
                    />

                    {/* 2. Loaded Company Summary + Compact Expandable Audit */}
                    <AnimatePresence>
                      {stockResult && (
                        <motion.div
                          initial={{ opacity: 0, y: 18 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 18 }}
                          transition={{ duration: 0.45 }}
                        >
                          <div className="ws-glass-card">
                            <div className="ws-company-header">
                              <div className="ws-company-title-area">
                                <h2>
                                  <span>{stockResult.source_metadata.company_name}</span>
                                  <span className="ticker-highlight">
                                    ({stockResult.source_metadata.ticker})
                                  </span>
                                </h2>
                                <p className="ws-company-sector">
                                  Sector:{" "}
                                  <strong style={{ color: "var(--ws-text-primary)" }}>
                                    {stockResult.company_profile.sector || "Not Available"}
                                  </strong>{" "}
                                  | Industry:{" "}
                                  <strong style={{ color: "var(--ws-text-primary)" }}>
                                    {stockResult.company_profile.industry || "Not Available"}
                                  </strong>
                                </p>
                              </div>

                              {isSavedInWatchlist ? (
                                <motion.button
                                  className="ws-btn-outline ws-btn-watchlist in-watchlist"
                                  onClick={() => {
                                    if (onRemoveFromWatchlist) {
                                      const match = watchlist?.find(
                                        (item) =>
                                          item.ticker_symbol?.toUpperCase() === currentTicker?.toUpperCase() ||
                                          item.ticker_symbol?.split(".")[0]?.toUpperCase() ===
                                            currentTicker?.split(".")[0]?.toUpperCase()
                                      );
                                      onRemoveFromWatchlist(match?.id, currentTicker);
                                    }
                                  }}
                                  whileHover={{ scale: 1.03 }}
                                  whileTap={{ scale: 0.97 }}
                                  title="Click to remove from favorites"
                                >
                                  <Check size={14} color="#00ff87" />
                                  <span>Saved in Watchlist (Remove)</span>
                                </motion.button>
                              ) : (
                                <motion.button
                                  className="ws-btn-outline"
                                  onClick={onAddToWatchlist}
                                  whileHover={{ scale: 1.04 }}
                                  whileTap={{ scale: 0.96 }}
                                >
                                  <Bookmark size={14} />
                                  <span>+ Add to Watchlist</span>
                                </motion.button>
                              )}
                            </div>

                            <div className="ws-badge-row">
                              <span className="ws-badge">
                                Exchange: <strong>{stockResult.source_metadata.exchange}</strong>
                              </span>
                              <span className="ws-badge">
                                Currency: <strong>{stockResult.source_metadata.currency}</strong>
                              </span>
                              <span className="ws-badge">
                                Market Cap:{" "}
                                <strong style={{ color: "var(--ws-accent-green)" }}>
                                  {formatMarketCap(
                                    stockResult.company_profile.market_cap,
                                    stockResult.source_metadata.currency
                                  )}
                                </strong>
                              </span>
                              {stockResult.company_profile.website &&
                                stockResult.company_profile.website !== "Not Available" && (
                                  <a
                                    href={stockResult.company_profile.website}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="ws-badge ws-website-link"
                                  >
                                    Website:{" "}
                                    <strong>
                                      {stockResult.company_profile.website.replace(/^https?:\/\//, "")}
                                    </strong>
                                    <ExternalLink size={12} style={{ marginLeft: 4 }} />
                                  </a>
                                )}
                            </div>

                            <div className="ws-tracking-pill">
                              <div className="ws-live-pulse" />
                              <span>
                                Data Provider:{" "}
                                <strong>{stockResult.source_metadata.data_source}</strong>
                              </span>
                              <span className="ws-tracking-divider">•</span>
                              <span>
                                UTC Retrieved:{" "}
                                <strong>
                                  {new Date(stockResult.source_metadata.retrieved_at).toUTCString()}
                                </strong>
                              </span>
                              {stockResult.source_metadata.source_url && (
                                <>
                                  <span className="ws-tracking-divider">•</span>
                                  <a
                                    href={stockResult.source_metadata.source_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="ws-source-link"
                                  >
                                    Source Link <ExternalLink size={11} />
                                  </a>
                                </>
                              )}
                            </div>

                            {stockResult.company_profile.description && (
                              <div className="ws-company-desc">
                                <p style={{ margin: 0 }}>
                                  {formatDescription(
                                    stockResult.company_profile.description,
                                    descExpanded
                                  )}
                                </p>
                                {stockResult.company_profile.description.length > 350 && (
                                  <button
                                    type="button"
                                    className="ws-read-more-btn"
                                    onClick={() => setDescExpanded((prev) => !prev)}
                                  >
                                    {descExpanded ? "Show Less ↑" : "Show More Description ↓"}
                                  </button>
                                )}
                              </div>
                            )}

                            {/* Compact Expandable Data Validation Audit Bar */}
                            {stockResult.validation_summary && (
                              <div className="ws-compact-audit-bar">
                                <button
                                  type="button"
                                  className="ws-compact-audit-toggle"
                                  onClick={() => setAuditExpanded((prev) => !prev)}
                                >
                                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                    <ShieldCheck size={15} color="#00ff87" />
                                    <span>Data Quality & Validation Audit</span>
                                    <span
                                      className={`ws-count-badge ${
                                        stockResult.validation_summary.status === "PASS"
                                          ? "status-pass"
                                          : ""
                                      }`}
                                    >
                                      {stockResult.validation_summary.status} •{" "}
                                      {stockResult.validation_summary.valid_records_returned} Valid Records
                                    </span>
                                  </div>
                                  <span className="ws-audit-expand-label">
                                    {auditExpanded ? (
                                      <>
                                        Hide Details <ChevronUp size={14} />
                                      </>
                                    ) : (
                                      <>
                                        Inspect Audit <ChevronDown size={14} />
                                      </>
                                    )}
                                  </span>
                                </button>

                                <AnimatePresence>
                                  {auditExpanded && (
                                    <motion.div
                                      initial={{ opacity: 0, height: 0 }}
                                      animate={{ opacity: 1, height: "auto" }}
                                      exit={{ opacity: 0, height: 0 }}
                                      transition={{ duration: 0.25 }}
                                      style={{ overflow: "hidden" }}
                                    >
                                      <div className="ws-stats-grid" style={{ marginTop: 14 }}>
                                        <div className="ws-stat-card">
                                          <span className="ws-stat-label">Initial Downloaded</span>
                                          <span className="ws-stat-val">
                                            <AnimatedCounter
                                              value={stockResult.validation_summary.initial_records}
                                            />
                                          </span>
                                        </div>
                                        <div className="ws-stat-card">
                                          <span className="ws-stat-label">Valid OHLCV Records</span>
                                          <span className="ws-stat-val positive">
                                            <AnimatedCounter
                                              value={
                                                stockResult.validation_summary.valid_records_returned
                                              }
                                            />
                                          </span>
                                        </div>
                                        <div className="ws-stat-card">
                                          <span className="ws-stat-label">
                                            Duplicate Dates Filtered
                                          </span>
                                          <span className="ws-stat-val">
                                            <AnimatedCounter
                                              value={
                                                stockResult.validation_summary.duplicates_removed
                                              }
                                            />
                                          </span>
                                        </div>
                                        <div className="ws-stat-card">
                                          <span className="ws-stat-label">
                                            Invalid Dates Dropped
                                          </span>
                                          <span className="ws-stat-val">
                                            <AnimatedCounter
                                              value={
                                                stockResult.validation_summary.invalid_dates_dropped ||
                                                0
                                              }
                                            />
                                          </span>
                                        </div>
                                        <div className="ws-stat-card">
                                          <span className="ws-stat-label">
                                            Missing Values Detected
                                          </span>
                                          <span className="ws-stat-val">
                                            <AnimatedCounter
                                              value={
                                                stockResult.validation_summary
                                                  .missing_values_detected ||
                                                stockResult.validation_summary
                                                  .missing_values_filled ||
                                                0
                                              }
                                            />
                                          </span>
                                        </div>
                                        <div className="ws-stat-card">
                                          <span className="ws-stat-label">
                                            Inconsistent Prices Dropped
                                          </span>
                                          <span className="ws-stat-val">
                                            <AnimatedCounter
                                              value={
                                                stockResult.validation_summary
                                                  .inconsistent_rows_dropped
                                              }
                                            />
                                          </span>
                                        </div>
                                      </div>
                                    </motion.div>
                                  )}
                                </AnimatePresence>
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* 3. The 4 Agent Options Grid (Click to navigate to dedicated Agent Page) */}
                    <AIAgentCards
                      agentAnalysis={agentAnalysis}
                      agentLoading={agentLoading}
                      hasStock={Boolean(stockResult)}
                      stockResult={stockResult}
                      onRunAnalysis={() =>
                        stockResult &&
                        onRunAgentAnalysis(
                          stockResult.source_metadata.ticker,
                          stockResult.source_metadata.exchange,
                          period
                        )
                      }
                      onOpenAgentPage={(agentId) => navigateToPage(agentId)}
                    />
                  </motion.div>
                )}

                {activePage === "fundamental" && (
                  <motion.div
                    key="page-fundamental"
                    custom={navDirection}
                    variants={pageTransitionVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="ws-3d-page-layer"
                  >
                    <FundamentalAgentPage
                      stockResult={stockResult}
                      fundamentalData={agentAnalysis?.fundamental}
                      agentLoading={agentLoading}
                      market={market}
                      onNavigate={navigateToPage}
                      onQuickSearch={handleQuickStockTrigger}
                      onRunAnalysis={() =>
                        stockResult &&
                        onRunAgentAnalysis(
                          stockResult.source_metadata.ticker,
                          stockResult.source_metadata.exchange,
                          period
                        )
                      }
                    />
                  </motion.div>
                )}

                {activePage === "technical" && (
                  <motion.div
                    key="page-technical"
                    custom={navDirection}
                    variants={pageTransitionVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="ws-3d-page-layer"
                  >
                    <TechnicalAgentPage
                      stockResult={stockResult}
                      technicalData={agentAnalysis?.technical}
                      agentLoading={agentLoading}
                      market={market}
                      period={period}
                      onPeriodChange={handlePeriodChange}
                      loading={loading}
                      chartLoading={chartLoading}
                      onNavigate={navigateToPage}
                      onQuickSearch={handleQuickStockTrigger}
                      onRunAnalysis={() =>
                        stockResult &&
                        onRunAgentAnalysis(
                          stockResult.source_metadata.ticker,
                          stockResult.source_metadata.exchange,
                          period
                        )
                      }
                    />
                  </motion.div>
                )}

                {activePage === "sentiment" && (
                  <motion.div
                    key="page-sentiment"
                    custom={navDirection}
                    variants={pageTransitionVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="ws-3d-page-layer"
                  >
                    <NewsSentimentAgentPage
                      stockResult={stockResult}
                      newsData={agentAnalysis?.news}
                      agentLoading={agentLoading}
                      market={market}
                      onNavigate={navigateToPage}
                      onQuickSearch={handleQuickStockTrigger}
                      onRunAnalysis={() =>
                        stockResult &&
                        onRunAgentAnalysis(
                          stockResult.source_metadata.ticker,
                          stockResult.source_metadata.exchange,
                          period
                        )
                      }
                    />
                  </motion.div>
                )}

                {activePage === "risk" && (
                  <motion.div
                    key="page-risk"
                    custom={navDirection}
                    variants={pageTransitionVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="ws-3d-page-layer"
                  >
                    <RiskAgentPage
                      stockResult={stockResult}
                      riskData={agentAnalysis?.risk}
                      agentLoading={agentLoading}
                      market={market}
                      onNavigate={navigateToPage}
                      onQuickSearch={handleQuickStockTrigger}
                      onRunAnalysis={() =>
                        stockResult &&
                        onRunAgentAnalysis(
                          stockResult.source_metadata.ticker,
                          stockResult.source_metadata.exchange,
                          period
                        )
                      }
                    />
                  </motion.div>
                )}

                {activePage === "report" && (
                  <motion.div
                    key="page-report"
                    custom={navDirection}
                    variants={pageTransitionVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="ws-3d-page-layer"
                  >
                    <ResearchReportPage
                      stockResult={stockResult}
                      market={market}
                      period={period}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </main>
      </div>
    </div>
  );
}
