import { useState, useEffect, useRef } from "react";
import {
  FileText,
  Download,
  RefreshCw,
  Clock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ExternalLink,
  History,
  Sparkles,
} from "lucide-react";
import {
  startResearchTask,
  getResearchTaskStatus,
  fetchResearchReportsHistory,
  fetchResearchReportById,
  downloadResearchReport,
  fetchSupervisorAnalysis,
  fetchMultiAgentAnalysis,
} from "../../api";

const STATUS_STYLE = {
  Pending: { color: "#f59e0b", bg: "rgba(245, 158, 11, 0.14)", Icon: Clock },
  "In Progress": { color: "#38bdf8", bg: "rgba(56, 189, 248, 0.14)", Icon: RefreshCw },
  Completed: { color: "#10b981", bg: "rgba(16, 185, 129, 0.14)", Icon: CheckCircle2 },
  Failed: { color: "#ef4444", bg: "rgba(239, 68, 68, 0.14)", Icon: XCircle },
};

function fmtNum(val, suffix = "") {
  if (val === null || val === undefined || Number.isNaN(val)) return "N/A";
  return `${Number(val).toFixed(2)}${suffix}`;
}

function buildClientReport(pkg, stockResult, ticker, exchange, period) {
  const nowIso = new Date().toISOString();
  const profile = stockResult?.company_profile || {};
  const fund = pkg.fundamental;
  const tech = pkg.technical;
  const news = pkg.news;
  const risk = pkg.risk;
  const conflicts = pkg.conflicts || [];

  return {
    title: `Stock Research Report: ${profile.company_name || pkg.company_name || ticker} (${ticker})`,
    company_overview: {
      company_name: profile.company_name || pkg.company_name || ticker,
      ticker,
      exchange: profile.exchange || exchange,
      currency: profile.currency || pkg.currency || (exchange === "NSE" || exchange === "BSE" ? "INR" : "USD"),
      sector: profile.sector || risk?.sector || "Not Available",
      industry: profile.industry || "Not Available",
      description: profile.description || "Company business profile description.",
      report_generation_date: nowIso,
      analysis_period: period || "6mo",
      workflow_status: pkg.workflow_status || "completed",
      supervisor_summary: pkg.supervisor_summary || "Multi-agent research analysis completed.",
    },
    fundamental_analysis: fund
      ? {
          available: true,
          rating: fund.rating,
          overall_fundamental_score: fund.overall_fundamental_score,
          ratios: fund.ratios,
          summary_explanation: fund.summary_explanation,
        }
      : { available: false, summary_explanation: "Fundamental analysis unavailable." },
    technical_analysis: tech
      ? {
          available: true,
          overall_technical_score: tech.overall_technical_score,
          indicators_summary: tech.indicators_summary,
          signal_summary: tech.signal_summary,
          disclaimer: tech.disclaimer,
        }
      : { available: false, signal_summary: "Technical analysis unavailable." },
    news_sentiment: news
      ? {
          available: true,
          overall_sentiment_label: news.overall_sentiment_label,
          total_articles_analyzed: news.total_articles_analyzed,
          articles: news.articles || [],
          summary_explanation: news.summary_explanation,
        }
      : { available: false, articles: [], summary_explanation: "News analysis unavailable." },
    risk_assessment: risk
      ? {
          available: true,
          overall_risk_level: risk.overall_risk_level,
          risk_score: risk.risk_score,
          historical_volatility_pct: risk.historical_volatility_pct,
          maximum_drawdown_pct: risk.maximum_drawdown_pct,
          summary_explanation: risk.summary_explanation,
          disclaimer: risk.disclaimer,
        }
      : { available: false, summary_explanation: "Risk assessment unavailable." },
    conflicting_findings: {
      has_conflicts: conflicts.length > 0,
      conflicts,
      summary:
        conflicts.length > 0
          ? `${conflicts.length} cross-agent divergence(s) identified.`
          : "No major conflicting findings were detected across the executed agents.",
    },
    sources_and_limitations: {
      data_retrieval_timestamp: nowIso,
      sources: [
        {
          section: "Market Data",
          source_name: "Yahoo Finance (yfinance)",
          source_url: `https://finance.yahoo.com/quote/${ticker}`,
        },
        ...(news?.articles || []).slice(0, 6).map((a) => ({
          section: "News & Sentiment",
          source_name: `${a.publisher} — ${a.title}`,
          source_url: a.source_url,
        })),
      ],
      disclaimer:
        "This report is for informational and educational stock research purposes only and does not constitute investment advice.",
    },
  };
}

function renderClientMarkdown(report) {
  const ov = report.company_overview;
  return [
    `# ${report.title}`,
    `- Generated: ${ov.report_generation_date}`,
    `- Period: ${ov.analysis_period} | Exchange: ${ov.exchange}`,
    "",
    "## A. Company Overview",
    ov.description,
    "",
    `> **Supervisor Summary:** ${ov.supervisor_summary}`,
    "",
    "## B. Fundamental Analysis",
    report.fundamental_analysis?.summary_explanation || "N/A",
    "",
    "## C. Technical Analysis",
    report.technical_analysis?.signal_summary || "N/A",
    "",
    "## D. News and Sentiment Summary",
    report.news_sentiment?.summary_explanation || "N/A",
    "",
    "## E. Risk Assessment",
    report.risk_assessment?.summary_explanation || "N/A",
    "",
    "## F. Conflicting Findings",
    report.conflicting_findings?.summary || "N/A",
    "",
    "## G. Sources & Disclaimer",
    report.sources_and_limitations?.disclaimer || "",
  ].join("\n");
}

export default function ResearchReportPage({ stockResult, market, period }) {
  const [taskState, setTaskState] = useState(null);
  const [activeReport, setActiveReport] = useState(null);
  const [historyList, setHistoryList] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [startingTask, setStartingTask] = useState(false);
  const [downloading, setDownloading] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  const pollTimerRef = useRef(null);

  const activeTicker = stockResult?.source_metadata?.ticker || "";
  const activeExchange = stockResult?.source_metadata?.exchange || market || "NSE";

  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const rows = await fetchResearchReportsHistory();
      setHistoryList(rows || []);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadHistory();
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, []);

  const loadReportById = async (reportId) => {
    try {
      setErrorMsg(null);
      const data = await fetchResearchReportById(reportId);
      setActiveReport(data);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleGenerateReport = async () => {
    if (!activeTicker) {
      setErrorMsg("Please search and select a stock first before generating a research report.");
      return;
    }
    setErrorMsg(null);
    setStartingTask(true);
    if (pollTimerRef.current) clearInterval(pollTimerRef.current);

    try {
      const created = await startResearchTask(activeTicker, activeExchange, period || "6mo");
      setTaskState(created);
      loadHistory();

      pollTimerRef.current = setInterval(async () => {
        try {
          const st = await getResearchTaskStatus(created.task_id);
          setTaskState(st);
          if (st.status === "Completed") {
            clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
            await loadHistory();
            if (st.report_id) {
              await loadReportById(st.report_id);
            }
          } else if (st.status === "Failed") {
            clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
            setErrorMsg(st.error_message || "Research task failed.");
            await loadHistory();
          }
        } catch (pollErr) {
          clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
          setErrorMsg(pollErr.message);
        }
      }, 2000);
    } catch (err) {
      if (err.status === 404) {
        // Fallback when backend hasn't deployed /api/research/tasks yet
        try {
          setTaskState({ task_id: "live", ticker: activeTicker, status: "In Progress" });
          let pkg;
          try {
            pkg = await fetchSupervisorAnalysis(activeTicker, activeExchange, period || "6mo");
          } catch {
            pkg = await fetchMultiAgentAnalysis(activeTicker, activeExchange, period || "6mo");
          }
          const reportObj = buildClientReport(pkg, stockResult, activeTicker, activeExchange, period || "6mo");
          setActiveReport({
            report_id: null,
            ticker: activeTicker,
            company_name: reportObj.company_overview.company_name,
            report: reportObj,
            isClientGenerated: true,
          });
          setTaskState({ task_id: "live", ticker: activeTicker, status: "Completed" });
        } catch (fallbackErr) {
          setTaskState({ task_id: "live", ticker: activeTicker, status: "Failed" });
          setErrorMsg(fallbackErr.message);
        }
      } else {
        setErrorMsg(err.message);
      }
    } finally {
      setStartingTask(false);
    }
  };

  const handleDownload = async (reportId, format, ticker) => {
    setDownloading(`${reportId || "local"}-${format}`);
    setErrorMsg(null);
    try {
      if (!reportId && activeReport?.report) {
        if (format === "markdown" || format === "md") {
          const md = renderClientMarkdown(activeReport.report);
          const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `${ticker || "stock"}_research_report.md`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.URL.revokeObjectURL(url);
        } else {
          window.print();
        }
        return;
      }
      await downloadResearchReport(reportId, format, ticker || "stock");
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setDownloading(null);
    }
  };

  const reportData = activeReport?.report;
  const statusMeta = taskState ? STATUS_STYLE[taskState.status] || STATUS_STYLE.Pending : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      {/* Header & Action Bar */}
      <div className="ws-card" style={{ padding: "1.5rem" }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "1rem",
          }}
        >
          <div>
            <h2 style={{ margin: 0, display: "flex", alignItems: "center", gap: "0.5rem", color: "#f8fafc" }}>
              <FileText size={20} color="#a78bfa" />
              Consolidated Stock Research Report
            </h2>
            <p style={{ margin: "0.35rem 0 0", color: "#94a3b8", fontSize: "0.9rem" }}>
              Combines Supervisor Agent findings (Fundamental, Technical, News & Sentiment, Risk) into a persistent, downloadable report.
            </p>
          </div>

          <button
            type="button"
            onClick={handleGenerateReport}
            disabled={startingTask || !activeTicker || taskState?.status === "In Progress" || taskState?.status === "Pending"}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.5rem",
              padding: "0.65rem 1.2rem",
              borderRadius: "10px",
              border: "1px solid rgba(167, 139, 250, 0.5)",
              background: "linear-gradient(135deg, rgba(139, 92, 246, 0.3), rgba(59, 130, 246, 0.25))",
              color: "#f8fafc",
              fontWeight: 600,
              cursor: !activeTicker ? "not-allowed" : "pointer",
              opacity: !activeTicker ? 0.6 : 1,
            }}
          >
            <Sparkles size={16} />
            {startingTask
              ? "Starting..."
              : activeTicker
              ? `Generate Report for ${activeTicker}`
              : "Search a Stock First"}
          </button>
        </div>

        {/* Live Task Status Banner */}
        {taskState && statusMeta && (
          <div
            style={{
              marginTop: "1rem",
              padding: "0.75rem 1rem",
              borderRadius: "10px",
              background: statusMeta.bg,
              border: `1px solid ${statusMeta.color}55`,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "0.5rem",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: statusMeta.color, fontWeight: 600 }}>
              <statusMeta.Icon size={16} />
              <span>
                Task #{taskState.task_id} ({taskState.ticker}): {taskState.status}
              </span>
            </div>
            {taskState.duration_seconds != null && (
              <span style={{ color: "#cbd5e1", fontSize: "0.85rem" }}>
                Completed in {taskState.duration_seconds}s
              </span>
            )}
          </div>
        )}

        {errorMsg && (
          <div
            style={{
              marginTop: "1rem",
              padding: "0.75rem 1rem",
              borderRadius: "10px",
              background: "rgba(239, 68, 68, 0.14)",
              border: "1px solid rgba(239, 68, 68, 0.4)",
              color: "#fca5a5",
              fontSize: "0.9rem",
            }}
          >
            {errorMsg}
          </div>
        )}
      </div>

      {/* Active Report Viewer */}
      {reportData && (
        <div className="ws-card" style={{ padding: "1.5rem", display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "1rem",
              borderBottom: "1px solid rgba(148, 163, 184, 0.2)",
              paddingBottom: "1rem",
            }}
          >
            <div>
              <h3 style={{ margin: 0, color: "#f8fafc" }}>{reportData.title}</h3>
              <span style={{ color: "#94a3b8", fontSize: "0.85rem" }}>
                Period: {reportData.company_overview.analysis_period} | Exchange: {reportData.company_overview.exchange} | Generated:{" "}
                {new Date(reportData.company_overview.report_generation_date).toLocaleString()}
              </span>
            </div>

            <div style={{ display: "flex", gap: "0.6rem" }}>
              <button
                type="button"
                onClick={() => handleDownload(activeReport.report_id, "pdf", activeReport.ticker)}
                disabled={downloading === `${activeReport.report_id}-pdf`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.4rem",
                  padding: "0.5rem 0.9rem",
                  borderRadius: "8px",
                  border: "1px solid rgba(56, 189, 248, 0.5)",
                  background: "rgba(56, 189, 248, 0.15)",
                  color: "#e0f2fe",
                  cursor: "pointer",
                  fontWeight: 600,
                }}
              >
                <Download size={14} />
                {downloading === `${activeReport.report_id}-pdf` ? "Preparing PDF..." : "Download PDF"}
              </button>

              <button
                type="button"
                onClick={() => handleDownload(activeReport.report_id, "markdown", activeReport.ticker)}
                disabled={downloading === `${activeReport.report_id}-markdown`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.4rem",
                  padding: "0.5rem 0.9rem",
                  borderRadius: "8px",
                  border: "1px solid rgba(16, 185, 129, 0.5)",
                  background: "rgba(16, 185, 129, 0.15)",
                  color: "#d1fae5",
                  cursor: "pointer",
                  fontWeight: 600,
                }}
              >
                <Download size={14} />
                {downloading === `${activeReport.report_id}-markdown` ? "Preparing MD..." : "Download Markdown"}
              </button>
            </div>
          </div>

          {/* Section A: Company Overview */}
          <section>
            <h4 style={{ color: "#38bdf8", marginBottom: "0.4rem" }}>A. Company Overview</h4>
            <p style={{ color: "#cbd5e1", margin: "0 0 0.5rem", fontSize: "0.92rem", lineHeight: 1.55 }}>
              <strong>Sector:</strong> {reportData.company_overview.sector} | <strong>Industry:</strong>{" "}
              {reportData.company_overview.industry} | <strong>Currency:</strong> {reportData.company_overview.currency}
            </p>
            <p style={{ color: "#94a3b8", margin: "0 0 0.5rem", fontSize: "0.9rem", lineHeight: 1.55 }}>
              {reportData.company_overview.description}
            </p>
            <p style={{ color: "#e2e8f0", margin: 0, fontSize: "0.9rem", background: "rgba(15, 23, 42, 0.5)", padding: "0.65rem", borderRadius: "8px" }}>
              <strong>Supervisor Summary:</strong> {reportData.company_overview.supervisor_summary}
            </p>
          </section>

          {/* Section B: Fundamental Analysis */}
          <section>
            <h4 style={{ color: "#38bdf8", marginBottom: "0.4rem" }}>B. Fundamental Analysis</h4>
            {reportData.fundamental_analysis?.available ? (
              <>
                <p style={{ color: "#cbd5e1", margin: "0 0 0.6rem", fontSize: "0.9rem" }}>
                  <strong>Rating:</strong> {reportData.fundamental_analysis.rating} (Score:{" "}
                  {fmtNum(reportData.fundamental_analysis.overall_fundamental_score)}/100) —{" "}
                  {reportData.fundamental_analysis.summary_explanation}
                </p>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0.6rem" }}>
                  {[
                    ["P/E Ratio", fmtNum(reportData.fundamental_analysis.ratios?.pe_ratio)],
                    ["P/B Ratio", fmtNum(reportData.fundamental_analysis.ratios?.pb_ratio)],
                    ["ROE", fmtNum(reportData.fundamental_analysis.ratios?.roe, "%")],
                    ["Debt/Equity", fmtNum(reportData.fundamental_analysis.ratios?.debt_to_equity)],
                    ["Gross Margin", fmtNum(reportData.fundamental_analysis.ratios?.gross_margin, "%")],
                    ["Net Margin", fmtNum(reportData.fundamental_analysis.ratios?.net_margin, "%")],
                  ].map(([label, val]) => (
                    <div
                      key={label}
                      style={{
                        padding: "0.6rem",
                        borderRadius: "8px",
                        background: "rgba(30, 41, 59, 0.6)",
                        border: "1px solid rgba(148, 163, 184, 0.15)",
                      }}
                    >
                      <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>{label}</div>
                      <div style={{ fontSize: "1rem", fontWeight: 700, color: "#f8fafc" }}>{val}</div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p style={{ color: "#94a3b8" }}>{reportData.fundamental_analysis?.summary_explanation}</p>
            )}
          </section>

          {/* Section C: Technical Analysis */}
          <section>
            <h4 style={{ color: "#38bdf8", marginBottom: "0.4rem" }}>C. Technical Analysis</h4>
            {reportData.technical_analysis?.available ? (
              <>
                <p style={{ color: "#cbd5e1", margin: "0 0 0.4rem", fontSize: "0.9rem" }}>
                  <strong>Trend:</strong> {reportData.technical_analysis.indicators_summary?.primary_trend} |{" "}
                  <strong>Price:</strong> {fmtNum(reportData.technical_analysis.indicators_summary?.current_price)} |{" "}
                  <strong>RSI-14:</strong> {fmtNum(reportData.technical_analysis.indicators_summary?.rsi_14)} (
                  {reportData.technical_analysis.indicators_summary?.rsi_condition}) |{" "}
                  <strong>MACD:</strong> {reportData.technical_analysis.indicators_summary?.macd_condition}
                </p>
                <p style={{ color: "#94a3b8", margin: "0 0 0.3rem", fontSize: "0.9rem" }}>
                  {reportData.technical_analysis.signal_summary}
                </p>
                <p style={{ color: "#64748b", margin: 0, fontSize: "0.8rem", fontStyle: "italic" }}>
                  {reportData.technical_analysis.disclaimer}
                </p>
              </>
            ) : (
              <p style={{ color: "#94a3b8" }}>{reportData.technical_analysis?.signal_summary}</p>
            )}
          </section>

          {/* Section D: News & Sentiment */}
          <section>
            <h4 style={{ color: "#38bdf8", marginBottom: "0.4rem" }}>D. News and Sentiment Summary</h4>
            {reportData.news_sentiment?.available ? (
              <>
                <p style={{ color: "#cbd5e1", margin: "0 0 0.5rem", fontSize: "0.9rem" }}>
                  <strong>Overall Sentiment:</strong> {reportData.news_sentiment.overall_sentiment_label} (Articles:{" "}
                  {reportData.news_sentiment.total_articles_analyzed}) — {reportData.news_sentiment.summary_explanation}
                </p>
                <ul style={{ margin: 0, paddingLeft: "1.2rem", color: "#cbd5e1", fontSize: "0.88rem" }}>
                  {(reportData.news_sentiment.articles || []).slice(0, 6).map((art, i) => (
                    <li key={i} style={{ marginBottom: "0.35rem" }}>
                      <strong>[{art.sentiment}]</strong>{" "}
                      <a href={art.source_url} target="_blank" rel="noreferrer" style={{ color: "#60a5fa" }}>
                        {art.title} <ExternalLink size={12} style={{ display: "inline" }} />
                      </a>{" "}
                      <span style={{ color: "#64748b" }}>({art.publisher}, {art.published_date})</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p style={{ color: "#94a3b8" }}>{reportData.news_sentiment?.summary_explanation}</p>
            )}
          </section>

          {/* Section E: Risk Assessment */}
          <section>
            <h4 style={{ color: "#38bdf8", marginBottom: "0.4rem" }}>E. Risk Assessment</h4>
            {reportData.risk_assessment?.available ? (
              <>
                <p style={{ color: "#cbd5e1", margin: "0 0 0.4rem", fontSize: "0.9rem" }}>
                  <strong>Overall Risk:</strong> {reportData.risk_assessment.overall_risk_level} (Score:{" "}
                  {fmtNum(reportData.risk_assessment.risk_score)}/100) | <strong>Volatility:</strong>{" "}
                  {fmtNum(reportData.risk_assessment.historical_volatility_pct, "%")} | <strong>Max Drawdown:</strong>{" "}
                  {fmtNum(reportData.risk_assessment.maximum_drawdown_pct, "%")}
                </p>
                <p style={{ color: "#94a3b8", margin: "0 0 0.4rem", fontSize: "0.9rem" }}>
                  {reportData.risk_assessment.summary_explanation}
                </p>
                <p style={{ color: "#64748b", margin: 0, fontSize: "0.8rem", fontStyle: "italic" }}>
                  {reportData.risk_assessment.disclaimer}
                </p>
              </>
            ) : (
              <p style={{ color: "#94a3b8" }}>{reportData.risk_assessment?.summary_explanation}</p>
            )}
          </section>

          {/* Section F: Conflicting Findings */}
          <section>
            <h4 style={{ color: "#f59e0b", marginBottom: "0.4rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
              <AlertTriangle size={16} />
              F. Conflicting Findings
            </h4>
            <p style={{ color: "#cbd5e1", margin: "0 0 0.4rem", fontSize: "0.9rem" }}>
              {reportData.conflicting_findings?.summary}
            </p>
            {(reportData.conflicting_findings?.conflicts || []).length > 0 && (
              <ul style={{ margin: 0, paddingLeft: "1.2rem", color: "#fde68a", fontSize: "0.88rem" }}>
                {reportData.conflicting_findings.conflicts.map((c, idx) => (
                  <li key={idx} style={{ marginBottom: "0.3rem" }}>
                    <strong>[{c.severity}]</strong> {c.description}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Section G: Sources, Timestamps & Limitations */}
          <section style={{ borderTop: "1px solid rgba(148, 163, 184, 0.2)", paddingTop: "0.9rem" }}>
            <h4 style={{ color: "#38bdf8", marginBottom: "0.4rem" }}>G. Sources, Timestamps, and Limitations</h4>
            <p style={{ color: "#94a3b8", fontSize: "0.82rem", margin: "0 0 0.4rem" }}>
              Data Retrieval Timestamp: {reportData.sources_and_limitations?.data_retrieval_timestamp}
            </p>
            <ul style={{ margin: "0 0 0.6rem", paddingLeft: "1.2rem", color: "#94a3b8", fontSize: "0.82rem" }}>
              {(reportData.sources_and_limitations?.sources || []).slice(0, 8).map((s, idx) => (
                <li key={idx}>
                  <strong>{s.section}:</strong>{" "}
                  {s.source_url ? (
                    <a href={s.source_url} target="_blank" rel="noreferrer" style={{ color: "#60a5fa" }}>
                      {s.source_name}
                    </a>
                  ) : (
                    s.source_name
                  )}
                </li>
              ))}
            </ul>
            <p style={{ color: "#64748b", fontSize: "0.8rem", margin: 0 }}>
              <strong>Disclaimer:</strong> {reportData.sources_and_limitations?.disclaimer}
            </p>
          </section>
        </div>
      )}

      {/* Previous Research Reports History */}
      <div className="ws-card" style={{ padding: "1.5rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
          <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: "0.5rem", color: "#f8fafc" }}>
            <History size={18} color="#38bdf8" />
            Previous Research Reports
          </h3>
          <button
            type="button"
            onClick={loadHistory}
            disabled={loadingHistory}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.35rem",
              padding: "0.4rem 0.75rem",
              borderRadius: "8px",
              border: "1px solid rgba(148, 163, 184, 0.3)",
              background: "rgba(30, 41, 59, 0.5)",
              color: "#cbd5e1",
              cursor: "pointer",
              fontSize: "0.82rem",
            }}
          >
            <RefreshCw size={13} />
            Refresh
          </button>
        </div>

        {historyList.length === 0 ? (
          <p style={{ color: "#94a3b8", margin: 0, fontSize: "0.9rem" }}>
            No research reports generated yet. Search a stock and click "Generate Report" above.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
            {historyList.map((item) => {
              const st = STATUS_STYLE[item.status] || STATUS_STYLE.Pending;
              return (
                <div
                  key={item.task_id}
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "0.75rem",
                    padding: "0.8rem 1rem",
                    borderRadius: "10px",
                    background: "rgba(15, 23, 42, 0.55)",
                    border: "1px solid rgba(148, 163, 184, 0.18)",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, color: "#f8fafc" }}>
                      {item.company_name} ({item.ticker}) — {item.exchange}
                    </div>
                    <div style={{ fontSize: "0.8rem", color: "#94a3b8" }}>
                      Period: {item.period} | {item.created_at ? new Date(item.created_at).toLocaleString() : ""}
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                    <span
                      style={{
                        padding: "0.25rem 0.6rem",
                        borderRadius: "999px",
                        fontSize: "0.78rem",
                        fontWeight: 600,
                        color: st.color,
                        background: st.bg,
                      }}
                    >
                      {item.status}
                    </span>

                    {item.report_id && (
                      <>
                        <button
                          type="button"
                          onClick={() => loadReportById(item.report_id)}
                          style={{
                            padding: "0.35rem 0.7rem",
                            borderRadius: "7px",
                            border: "1px solid rgba(167, 139, 250, 0.45)",
                            background: "rgba(167, 139, 250, 0.15)",
                            color: "#e9d5ff",
                            cursor: "pointer",
                            fontSize: "0.8rem",
                          }}
                        >
                          View Report
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(item.report_id, "pdf", item.ticker)}
                          style={{
                            padding: "0.35rem 0.65rem",
                            borderRadius: "7px",
                            border: "1px solid rgba(56, 189, 248, 0.45)",
                            background: "rgba(56, 189, 248, 0.15)",
                            color: "#e0f2fe",
                            cursor: "pointer",
                            fontSize: "0.8rem",
                          }}
                        >
                          PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(item.report_id, "markdown", item.ticker)}
                          style={{
                            padding: "0.35rem 0.65rem",
                            borderRadius: "7px",
                            border: "1px solid rgba(16, 185, 129, 0.45)",
                            background: "rgba(16, 185, 129, 0.15)",
                            color: "#d1fae5",
                            cursor: "pointer",
                            fontSize: "0.8rem",
                          }}
                        >
                          MD
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
