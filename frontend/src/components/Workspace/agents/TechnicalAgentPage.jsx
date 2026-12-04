import { useState } from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  LineChart,
  BarChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import { Activity, BarChart2, Info, ShieldCheck } from "lucide-react";
import AgentPageShell from "./AgentPageShell";
import Scroll3DMotionBox from "../Scroll3DMotionBox";
import StockPriceChart from "../StockPriceChart";
import AnimatedCounter from "../AnimatedCounter";

export default function TechnicalAgentPage({
  stockResult,
  technicalData,
  agentLoading,
  market,
  period,
  onPeriodChange,
  loading,
  chartLoading,
  onNavigate,
  onRunAnalysis,
  onQuickSearch,
}) {
  const [activeTab, setActiveTab] = useState("overlay"); // 'overlay' | 'rsi' | 'macd'
  const [visibleLines, setVisibleLines] = useState({
    close: true,
    sma_5: true,
    sma_20: true,
    sma_50: true,
    ema_12: true,
    ema_26: false,
  });

  const ticker = stockResult?.source_metadata?.ticker || technicalData?.ticker || "";
  const currency = stockResult?.source_metadata?.currency || technicalData?.currency || "USD";
  const series = technicalData?.chart_series || [];
  const summary = technicalData?.indicators_summary || {};
  const conditions = technicalData?.predefined_conditions || [];

  const toggleLine = (lineKey) => {
    setVisibleLines((prev) => ({ ...prev, [lineKey]: !prev[lineKey] }));
  };

  const trendColor =
    summary.primary_trend?.includes("Bullish") || summary.primary_trend?.includes("Upward")
      ? "#00ff87"
      : summary.primary_trend?.includes("Bearish") || summary.primary_trend?.includes("Downward")
      ? "#ef4444"
      : "#00e5ff";

  const headerBadge = technicalData ? (
    <span
      className="ws-count-badge"
      style={{
        color: trendColor,
        borderColor: `${trendColor}55`,
        background: `${trendColor}14`,
        fontWeight: 700,
      }}
    >
      Trend: {summary.primary_trend || "Neutral"} ({Math.round(technicalData.overall_technical_score || 0)}/100)
    </span>
  ) : null;

  return (
    <AgentPageShell
      agentId="technical"
      stockResult={stockResult}
      agentData={technicalData}
      agentLoading={agentLoading}
      market={market}
      onNavigate={onNavigate}
      onRunAnalysis={onRunAnalysis}
      onQuickSearch={onQuickSearch}
      headerBadge={headerBadge}
    >
      {/* 1. Interactive Price & Volume Analytics */}
      {stockResult?.ohlcv_data && (
        <Scroll3DMotionBox glowColor="#00e5ff">
          <StockPriceChart
            ohlcvData={stockResult.ohlcv_data}
            currency={currency}
            activePeriod={period}
            onPeriodChange={onPeriodChange}
            loading={loading}
            chartLoading={chartLoading}
          />
        </Scroll3DMotionBox>
      )}

      {/* 2. Module 4 Technical Indicators Studio (Embedded) */}
      {technicalData && (
        <Scroll3DMotionBox glowColor="#00e5ff">
          <div className="ws-glass-card">
            <div className="ws-card-header">
              <div className="ws-card-title">
                <Activity size={16} color="#00e5ff" />
                <span>Technical Indicators Studio — Moving Averages, RSI-14 & MACD</span>
              </div>
              {technicalData.overall_technical_score != null && (
                <div className="ws-agent-score-pill" style={{ color: "#00e5ff", borderColor: "rgba(0, 229, 255, 0.4)" }}>
                  Signal Score: <AnimatedCounter value={Math.round(technicalData.overall_technical_score)} /> / 100
                </div>
              )}
            </div>

            {technicalData.signal_summary && (
              <div
                className="ws-agent-callout"
                style={{
                  borderLeftColor: "#00e5ff",
                  background: "rgba(0, 229, 255, 0.06)",
                  marginBottom: 18,
                }}
              >
                <Info size={16} color="#00e5ff" style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong style={{ color: "#00e5ff", fontSize: 11, fontFamily: "var(--ws-font-mono)" }}>
                    TECHNICAL AGENT MARKET BEHAVIOUR ASSESSMENT:
                  </strong>
                  <p style={{ margin: "4px 0 0", fontSize: 13, lineHeight: 1.55, color: "#e2e8f0" }}>
                    {technicalData.signal_summary}
                  </p>
                </div>
              </div>
            )}

            {/* Indicator Metrics Grid */}
            <div className="ws-stats-grid" style={{ marginBottom: 18 }}>
              <div className="ws-stat-card">
                <span className="ws-stat-label">Last Close</span>
                <span className="ws-stat-val">
                  {currency} {summary.current_price?.toFixed(2)}
                </span>
              </div>
              <div className="ws-stat-card">
                <span className="ws-stat-label">5-Day SMA</span>
                <span className="ws-stat-val" style={{ color: "#fbbf24" }}>
                  {summary.sma_5 ? `${currency} ${summary.sma_5.toFixed(2)}` : "N/A (<5d)"}
                </span>
              </div>
              <div className="ws-stat-card">
                <span className="ws-stat-label">20-Day SMA</span>
                <span className="ws-stat-val" style={{ color: "#00e5ff" }}>
                  {summary.sma_20 ? `${currency} ${summary.sma_20.toFixed(2)}` : "N/A (<20d)"}
                </span>
              </div>
              <div className="ws-stat-card">
                <span className="ws-stat-label">50-Day SMA</span>
                <span className="ws-stat-val" style={{ color: "#f59e0b" }}>
                  {summary.sma_50 ? `${currency} ${summary.sma_50.toFixed(2)}` : "N/A (<50d)"}
                </span>
              </div>
              <div className="ws-stat-card">
                <span className="ws-stat-label">RSI (14-Day)</span>
                <span
                  className="ws-stat-val"
                  style={{
                    color:
                      summary.rsi_14 >= 70
                        ? "#ef4444"
                        : summary.rsi_14 <= 30
                        ? "#00ff87"
                        : "#00e5ff",
                  }}
                >
                  {summary.rsi_14?.toFixed(1)}{" "}
                  <span style={{ fontSize: 10, color: "#94a3b8" }}>({summary.rsi_condition})</span>
                </span>
              </div>
              <div className="ws-stat-card">
                <span className="ws-stat-label">MACD Momentum</span>
                <span
                  className="ws-stat-val"
                  style={{
                    color: summary.macd_condition?.includes("Bullish") ? "#00ff87" : "#ef4444",
                    fontSize: 14,
                  }}
                >
                  {summary.macd_condition}
                </span>
              </div>
              <div className="ws-stat-card">
                <span className="ws-stat-label">12-Day / 26-Day EMA</span>
                <span className="ws-stat-val" style={{ fontSize: 13, color: "#c084fc" }}>
                  {summary.ema_12?.toFixed(2)} / {summary.ema_26?.toFixed(2)}
                </span>
              </div>
              <div className="ws-stat-card">
                <span className="ws-stat-label">Annualized Volatility</span>
                <span className="ws-stat-val">{summary.historical_volatility_pct}%</span>
              </div>
            </div>

            {/* Chart View Tabs & Line Toggles */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
                marginBottom: 12,
              }}
            >
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className={`ws-freq-btn ${activeTab === "overlay" ? "active" : ""}`}
                  onClick={() => setActiveTab("overlay")}
                >
                  Price + Moving Averages (SMA 5/20/50, EMA 12/26)
                </button>
                <button
                  type="button"
                  className={`ws-freq-btn ${activeTab === "rsi" ? "active" : ""}`}
                  onClick={() => setActiveTab("rsi")}
                >
                  RSI-14 Momentum Oscillator
                </button>
                <button
                  type="button"
                  className={`ws-freq-btn ${activeTab === "macd" ? "active" : ""}`}
                  onClick={() => setActiveTab("macd")}
                >
                  MACD (12, 26, 9) & Histogram
                </button>
              </div>

              {activeTab === "overlay" && (
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 11, color: "#94a3b8", marginRight: 4 }}>Filter:</span>
                  {[
                    { key: "close", label: "Close", color: "#00ff87" },
                    { key: "sma_5", label: "5-SMA", color: "#fbbf24" },
                    { key: "sma_20", label: "20-SMA", color: "#00e5ff" },
                    { key: "sma_50", label: "50-SMA", color: "#f59e0b" },
                    { key: "ema_12", label: "12-EMA", color: "#c084fc" },
                    { key: "ema_26", label: "26-EMA", color: "#f472b6" },
                  ].map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => toggleLine(item.key)}
                      style={{
                        background: visibleLines[item.key]
                          ? `${item.color}25`
                          : "rgba(255, 255, 255, 0.04)",
                        border: `1px solid ${
                          visibleLines[item.key] ? item.color : "rgba(255, 255, 255, 0.12)"
                        }`,
                        color: visibleLines[item.key] ? item.color : "#64748b",
                        padding: "3px 8px",
                        borderRadius: 4,
                        fontSize: 10,
                        fontFamily: "var(--ws-font-mono, monospace)",
                        cursor: "pointer",
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Technical Indicator Chart Canvas */}
            <div
              style={{
                width: "100%",
                height: 340,
                background: "rgba(5, 8, 14, 0.65)",
                borderRadius: 10,
                padding: 14,
                border: "1px solid var(--ws-border-glass-subtle)",
                marginBottom: 18,
              }}
            >
              <ResponsiveContainer width="100%" height="100%">
                {activeTab === "overlay" ? (
                  <ComposedChart data={series} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255, 255, 255, 0.05)" />
                    <XAxis dataKey="date" stroke="#64748b" fontSize={10} minTickGap={30} />
                    <YAxis stroke="#64748b" fontSize={10} domain={["auto", "auto"]} />
                    <Tooltip
                      contentStyle={{
                        background: "rgba(10, 18, 28, 0.95)",
                        border: "1px solid #00ff87",
                        borderRadius: 8,
                        fontSize: 11,
                      }}
                    />
                    {visibleLines.close && (
                      <Line type="monotone" dataKey="close" stroke="#00ff87" strokeWidth={2} dot={false} name="Close" />
                    )}
                    {visibleLines.sma_5 && (
                      <Line type="monotone" dataKey="sma_5" stroke="#fbbf24" strokeWidth={1.5} dot={false} name="5-SMA" />
                    )}
                    {visibleLines.sma_20 && (
                      <Line type="monotone" dataKey="sma_20" stroke="#00e5ff" strokeWidth={1.5} dot={false} strokeDasharray="3 3" name="20-SMA" />
                    )}
                    {visibleLines.sma_50 && (
                      <Line type="monotone" dataKey="sma_50" stroke="#f59e0b" strokeWidth={1.5} dot={false} strokeDasharray="5 5" name="50-SMA" />
                    )}
                    {visibleLines.ema_12 && (
                      <Line type="monotone" dataKey="ema_12" stroke="#c084fc" strokeWidth={1.2} dot={false} name="12-EMA" />
                    )}
                    {visibleLines.ema_26 && (
                      <Line type="monotone" dataKey="ema_26" stroke="#f472b6" strokeWidth={1.2} dot={false} name="26-EMA" />
                    )}
                  </ComposedChart>
                ) : activeTab === "rsi" ? (
                  <LineChart data={series} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255, 255, 255, 0.05)" />
                    <XAxis dataKey="date" stroke="#64748b" fontSize={10} minTickGap={30} />
                    <YAxis domain={[0, 100]} stroke="#64748b" fontSize={10} ticks={[30, 50, 70]} />
                    <ReferenceLine
                      y={70}
                      stroke="#ef4444"
                      strokeDasharray="3 3"
                      label={{ value: "Overbought (70)", fill: "#ef4444", fontSize: 10 }}
                    />
                    <ReferenceLine
                      y={50}
                      stroke="#64748b"
                      strokeDasharray="2 2"
                      label={{ value: "Neutral (50)", fill: "#64748b", fontSize: 9 }}
                    />
                    <ReferenceLine
                      y={30}
                      stroke="#00ff87"
                      strokeDasharray="3 3"
                      label={{ value: "Oversold (30)", fill: "#00ff87", fontSize: 10 }}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "rgba(10, 18, 28, 0.95)",
                        border: "1px solid #00e5ff",
                        borderRadius: 8,
                        fontSize: 11,
                      }}
                    />
                    <Line type="monotone" dataKey="rsi_14" stroke="#00e5ff" strokeWidth={2} dot={false} name="RSI-14" />
                  </LineChart>
                ) : (
                  <BarChart data={series} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255, 255, 255, 0.05)" />
                    <XAxis dataKey="date" stroke="#64748b" fontSize={10} minTickGap={30} />
                    <YAxis stroke="#64748b" fontSize={10} />
                    <Tooltip
                      contentStyle={{
                        background: "rgba(10, 18, 28, 0.95)",
                        border: "1px solid #10b981",
                        borderRadius: 8,
                        fontSize: 11,
                      }}
                    />
                    <ReferenceLine y={0} stroke="rgba(255, 255, 255, 0.2)" />
                    <Bar dataKey="macd_hist" fill="#00ff87" name="MACD Histogram" />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>

            {/* Predefined Technical Conditions */}
            {conditions.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <h5
                  style={{
                    fontSize: 12,
                    color: "var(--ws-text-secondary)",
                    marginBottom: 8,
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                    fontFamily: "var(--ws-font-mono, monospace)",
                  }}
                >
                  Predefined Conditions & Indicator Signals
                </h5>
                <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
                  {conditions.map((cond, i) => (
                    <li
                      key={i}
                      style={{
                        fontSize: 12,
                        color: "var(--ws-text-primary)",
                        padding: "8px 12px",
                        background: "rgba(0, 229, 255, 0.04)",
                        borderLeft: "3px solid #00e5ff",
                        borderRadius: 4,
                      }}
                    >
                      {cond}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Disclaimer */}
            <div
              style={{
                padding: "10px 14px",
                background: "rgba(245, 158, 11, 0.06)",
                border: "1px solid rgba(245, 158, 11, 0.25)",
                borderRadius: 6,
              }}
            >
              <p style={{ margin: 0, fontSize: 11, color: "#fbbf24", fontStyle: "italic", lineHeight: 1.4 }}>
                {technicalData.disclaimer ||
                  "Important: Technical indicators help us understand historical market conditions. They do not guarantee future stock price movements or provide certain predictions."}
              </p>
            </div>
          </div>
        </Scroll3DMotionBox>
      )}

      {/* 3. Structured Historical OHLCV Data Table */}
      {stockResult?.ohlcv_data && (
        <Scroll3DMotionBox glowColor="#00e5ff">
          <div className="ws-glass-card">
            <div className="ws-card-header">
              <div className="ws-card-title">
                <BarChart2 size={16} color="#00e5ff" />
                <span>
                  Structured OHLCV Historical Prices ({currency}) — {ticker}
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {stockResult.validation_summary && (
                  <span className="ws-count-badge status-pass" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <ShieldCheck size={12} /> OHLCV {stockResult.validation_summary.status}
                  </span>
                )}
                <span className="ws-count-badge">
                  <AnimatedCounter value={stockResult.ohlcv_data.length} /> Trading Days
                </span>
              </div>
            </div>

            <div className="ws-table-container">
              <table className="ws-table">
                <thead>
                  <tr>
                    <th>Trading Date</th>
                    <th>Open</th>
                    <th>High</th>
                    <th>Low</th>
                    <th>Close</th>
                    <th>Adj Close</th>
                    <th>Volume</th>
                  </tr>
                </thead>
                <tbody>
                  {stockResult.ohlcv_data
                    .slice()
                    .reverse()
                    .slice(0, 30)
                    .map((row, idx) => (
                      <tr key={idx}>
                        <td>{row.trading_date}</td>
                        <td>{Number(row.Open).toFixed(2)}</td>
                        <td>{Number(row.High).toFixed(2)}</td>
                        <td>{Number(row.Low).toFixed(2)}</td>
                        <td className="highlight-price">{Number(row.Close).toFixed(2)}</td>
                        <td>{row["Adj Close"] ? Number(row["Adj Close"]).toFixed(2) : "-"}</td>
                        <td>{Number(row.Volume).toLocaleString()}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </Scroll3DMotionBox>
      )}
    </AgentPageShell>
  );
}
