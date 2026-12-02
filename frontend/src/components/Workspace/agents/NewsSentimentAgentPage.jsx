import { useState, useMemo } from "react";
import {
  Radio,
  ExternalLink,
  AlertCircle,
  AlertTriangle,
  Calendar,
  Newspaper,
  CheckCircle2,
  Building2,
  Sparkles,
  Search,
  TrendingUp,
  TrendingDown,
  Minus,
  Scale,
  RefreshCw,
  Info,
} from "lucide-react";
import AgentPageShell from "./AgentPageShell";
import Scroll3DMotionBox from "../Scroll3DMotionBox";

const getSentimentColor = (sentiment) => {
  if (sentiment === "Positive" || sentiment === "Bullish") return "#00ff87";
  if (sentiment === "Negative" || sentiment === "Bearish") return "#ef4444";
  return "#38bdf8";
};

const getSentimentBg = (sentiment) => {
  if (sentiment === "Positive" || sentiment === "Bullish") return "rgba(0, 255, 135, 0.12)";
  if (sentiment === "Negative" || sentiment === "Bearish") return "rgba(239, 68, 68, 0.12)";
  return "rgba(56, 189, 248, 0.12)";
};

const getSentimentBorder = (sentiment) => {
  if (sentiment === "Positive" || sentiment === "Bullish") return "rgba(0, 255, 135, 0.35)";
  if (sentiment === "Negative" || sentiment === "Bearish") return "rgba(239, 68, 68, 0.35)";
  return "rgba(56, 189, 248, 0.35)";
};

export default function NewsSentimentAgentPage({
  stockResult,
  newsData,
  agentLoading,
  market,
  onNavigate,
  onRunAnalysis,
  onQuickSearch,
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [sentimentFilter, setSentimentFilter] = useState("ALL");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");

  const articles = useMemo(() => newsData?.articles || [], [newsData]);
  const breakdown = newsData?.sentiment_breakdown || {};
  const corporateEvents = newsData?.corporate_events_detailed || [];
  const conflictingReports = newsData?.conflicting_reports || [];

  const derivedOfficialCount = useMemo(() => {
    if (newsData?.official_announcements_count != null && newsData.official_announcements_count > 0) {
      return newsData.official_announcements_count;
    }
    return articles.filter((a) => a.is_official_announcement || a.source_type === "official_announcement").length;
  }, [newsData, articles]);

  const derivedNewsCount = useMemo(() => {
    if (newsData?.news_reports_count != null && newsData.news_reports_count > 0) {
      return newsData.news_reports_count;
    }
    if (newsData?.official_announcements_count != null && newsData.official_announcements_count > 0) {
      return Math.max(0, articles.length - newsData.official_announcements_count);
    }
    return Math.max(0, articles.length - derivedOfficialCount);
  }, [newsData, articles, derivedOfficialCount]);

  const formatPublishedDate = (rawDate) => {
    if (!rawDate) return "Recent";
    const parsed = new Date(rawDate);
    if (Number.isNaN(parsed.getTime())) return String(rawDate).slice(0, 16);
    return parsed.toLocaleDateString();
  };

  const availableCategories = useMemo(() => {
    const cats = new Set();
    articles.forEach((a) => {
      if (a.event_category) cats.add(a.event_category);
    });
    return Array.from(cats);
  }, [articles]);

  const filteredArticles = useMemo(() => {
    return articles.filter((art) => {
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const matchesTitle = art.title?.toLowerCase().includes(query);
        const matchesSummary = art.summary?.toLowerCase().includes(query);
        const matchesPublisher = art.publisher?.toLowerCase().includes(query);
        const matchesCat = art.event_category?.toLowerCase().includes(query);
        if (!matchesTitle && !matchesSummary && !matchesPublisher && !matchesCat) {
          return false;
        }
      }
      if (sentimentFilter !== "ALL" && art.sentiment !== sentimentFilter) return false;
      if (sourceFilter === "official" && !art.is_official_announcement) return false;
      if (sourceFilter === "news" && art.is_official_announcement) return false;
      if (categoryFilter !== "ALL" && art.event_category !== categoryFilter) return false;
      return true;
    });
  }, [articles, searchTerm, sentimentFilter, sourceFilter, categoryFilter]);

  const resetFilters = () => {
    setSearchTerm("");
    setSentimentFilter("ALL");
    setSourceFilter("ALL");
    setCategoryFilter("ALL");
  };

  const headerBadge = newsData ? (
    <span
      className="ws-count-badge"
      style={{
        color: getSentimentColor(newsData.overall_sentiment_label),
        borderColor: getSentimentBorder(newsData.overall_sentiment_label),
        background: getSentimentBg(newsData.overall_sentiment_label),
        fontWeight: 700,
      }}
    >
      Market Mood: {newsData.overall_sentiment_label} ({newsData.total_articles_analyzed} sources)
    </span>
  ) : null;

  return (
    <AgentPageShell
      agentId="sentiment"
      stockResult={stockResult}
      agentData={newsData}
      agentLoading={agentLoading}
      market={market}
      onNavigate={onNavigate}
      onRunAnalysis={onRunAnalysis}
      onQuickSearch={onQuickSearch}
      headerBadge={headerBadge}
    >
      {newsData && (
        <>
          {/* 1. Sentiment HUD & AI Summary */}
          <Scroll3DMotionBox glowColor="#2dd4bf">
            <div className="ws-glass-card">
              <div className="ws-card-header">
                <div className="ws-card-title">
                  <Radio size={16} color="#2dd4bf" />
                  <span>News & Sentiment Intelligence Overview</span>
                </div>
                <span className="ws-count-badge">
                  {newsData.total_articles_analyzed} Publications Analyzed
                </span>
              </div>

              {newsData.summary_explanation && (
                <div
                  className="ws-agent-callout"
                  style={{
                    borderLeftColor: "#2dd4bf",
                    background: "rgba(45, 212, 191, 0.06)",
                    marginBottom: 16,
                  }}
                >
                  <Info size={16} color="#2dd4bf" style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <strong style={{ color: "#2dd4bf", fontSize: 11, fontFamily: "var(--ws-font-mono)" }}>
                      CONTEXTUAL SENTIMENT SYNTHESIS:
                    </strong>
                    <p style={{ margin: "4px 0 0", fontSize: 13, lineHeight: 1.55, color: "#e2e8f0" }}>
                      {newsData.summary_explanation}
                    </p>
                  </div>
                </div>
              )}

              {/* Top Sentiment HUD Strip */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: 12,
                }}
              >
                <div className="ws-agent-subpanel">
                  <span className="ws-stat-label">AGGREGATE SENTIMENT SCORE</span>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
                    <strong
                      style={{
                        fontSize: 24,
                        fontWeight: 800,
                        fontFamily: "var(--ws-font-mono)",
                        color: getSentimentColor(newsData.overall_sentiment_label),
                      }}
                    >
                      {newsData.average_sentiment_score > 0
                        ? `+${newsData.average_sentiment_score}`
                        : newsData.average_sentiment_score}
                    </strong>
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: 700,
                        color: getSentimentColor(newsData.overall_sentiment_label),
                      }}
                    >
                      {newsData.overall_sentiment_label}
                    </span>
                  </div>
                  <span style={{ fontSize: 11, color: "var(--ws-text-muted)", marginTop: 4 }}>
                    Across {newsData.total_articles_analyzed} verified publications
                  </span>
                </div>

                <div className="ws-agent-subpanel">
                  <span className="ws-stat-label">SENTIMENT POLARITY FILTER</span>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                    <button
                      type="button"
                      onClick={() => setSentimentFilter(sentimentFilter === "Positive" ? "ALL" : "Positive")}
                      style={{
                        padding: "5px 10px",
                        borderRadius: 6,
                        fontSize: 11,
                        fontFamily: "var(--ws-font-mono)",
                        cursor: "pointer",
                        border: "1px solid rgba(0, 255, 135, 0.35)",
                        background:
                          sentimentFilter === "Positive"
                            ? "rgba(0, 255, 135, 0.25)"
                            : "rgba(0, 255, 135, 0.08)",
                        color: "#00ff87",
                        display: "flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <TrendingUp size={12} /> Positive: {breakdown.Positive || 0}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSentimentFilter(sentimentFilter === "Negative" ? "ALL" : "Negative")}
                      style={{
                        padding: "5px 10px",
                        borderRadius: 6,
                        fontSize: 11,
                        fontFamily: "var(--ws-font-mono)",
                        cursor: "pointer",
                        border: "1px solid rgba(239, 68, 68, 0.35)",
                        background:
                          sentimentFilter === "Negative"
                            ? "rgba(239, 68, 68, 0.25)"
                            : "rgba(239, 68, 68, 0.08)",
                        color: "#ef4444",
                        display: "flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <TrendingDown size={12} /> Negative: {breakdown.Negative || 0}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSentimentFilter(sentimentFilter === "Neutral" ? "ALL" : "Neutral")}
                      style={{
                        padding: "5px 10px",
                        borderRadius: 6,
                        fontSize: 11,
                        fontFamily: "var(--ws-font-mono)",
                        cursor: "pointer",
                        border: "1px solid rgba(148, 163, 184, 0.35)",
                        background:
                          sentimentFilter === "Neutral"
                            ? "rgba(148, 163, 184, 0.25)"
                            : "rgba(148, 163, 184, 0.08)",
                        color: "#94a3b8",
                        display: "flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <Minus size={12} /> Neutral: {breakdown.Neutral || 0}
                    </button>
                  </div>
                </div>

                <div className="ws-agent-subpanel">
                  <span className="ws-stat-label">SOURCE AUTHENTICITY FILTER</span>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                    <button
                      type="button"
                      onClick={() => setSourceFilter(sourceFilter === "official" ? "ALL" : "official")}
                      style={{
                        padding: "5px 10px",
                        borderRadius: 6,
                        fontSize: 11,
                        fontFamily: "var(--ws-font-mono)",
                        cursor: "pointer",
                        border: "1px solid rgba(99, 102, 241, 0.4)",
                        background:
                          sourceFilter === "official"
                            ? "rgba(99, 102, 241, 0.3)"
                            : "rgba(99, 102, 241, 0.1)",
                        color: "#818cf8",
                        display: "flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <Building2 size={12} /> Official: {derivedOfficialCount}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSourceFilter(sourceFilter === "news" ? "ALL" : "news")}
                      style={{
                        padding: "5px 10px",
                        borderRadius: 6,
                        fontSize: 11,
                        fontFamily: "var(--ws-font-mono)",
                        cursor: "pointer",
                        border: "1px solid rgba(56, 189, 248, 0.4)",
                        background:
                          sourceFilter === "news"
                            ? "rgba(56, 189, 248, 0.3)"
                            : "rgba(56, 189, 248, 0.1)",
                        color: "#38bdf8",
                        display: "flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <Newspaper size={12} /> News Media: {derivedNewsCount}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </Scroll3DMotionBox>

          {/* 2. Conflicting & Uncertain Reports + Corporate Events */}
          {(newsData.conflicting_reports_flag || newsData.uncertain_reports_flag || corporateEvents.length > 0) && (
            <Scroll3DMotionBox glowColor="#2dd4bf">
              <div className="ws-glass-card">
                {newsData.conflicting_reports_flag && (
                  <div
                    style={{
                      padding: "14px 16px",
                      background: "rgba(245, 158, 11, 0.08)",
                      border: "1px solid rgba(245, 158, 11, 0.35)",
                      borderRadius: 10,
                      marginBottom: 16,
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#f59e0b", fontWeight: 600, fontSize: 13 }}>
                      <AlertCircle size={17} />
                      <span>Conflicting News Reports Identified</span>
                    </div>
                    <p style={{ fontSize: 12, color: "#e2e8f0", margin: 0, lineHeight: 1.5 }}>
                      {newsData.conflicting_notes}
                    </p>
                    {conflictingReports.length > 0 && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
                        {conflictingReports.map((cr, idx) => (
                          <div
                            key={idx}
                            style={{
                              padding: "10px 12px",
                              background: "rgba(0, 0, 0, 0.35)",
                              borderRadius: 8,
                              fontSize: 11,
                              display: "grid",
                              gridTemplateColumns: "1fr 1fr",
                              gap: 12,
                            }}
                          >
                            <div>
                              <span style={{ color: "#00ff87", fontWeight: 600 }}>
                                Perspective A ({cr.source_a_name}):
                              </span>
                              <div style={{ color: "#cbd5e1", marginTop: 2 }}>{cr.source_a_claim}</div>
                              <a
                                href={cr.source_a_url}
                                target="_blank"
                                rel="noreferrer"
                                style={{ color: "#2dd4bf", display: "inline-flex", alignItems: "center", gap: 4, marginTop: 4 }}
                              >
                                Source Link <ExternalLink size={10} />
                              </a>
                            </div>
                            <div>
                              <span style={{ color: "#ef4444", fontWeight: 600 }}>
                                Perspective B ({cr.source_b_name}):
                              </span>
                              <div style={{ color: "#cbd5e1", marginTop: 2 }}>{cr.source_b_claim}</div>
                              <a
                                href={cr.source_b_url}
                                target="_blank"
                                rel="noreferrer"
                                style={{ color: "#2dd4bf", display: "inline-flex", alignItems: "center", gap: 4, marginTop: 4 }}
                              >
                                Source Link <ExternalLink size={10} />
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {newsData.uncertain_reports_flag && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "10px 14px",
                      background: "rgba(217, 119, 6, 0.1)",
                      border: "1px solid rgba(217, 119, 6, 0.3)",
                      borderRadius: 8,
                      marginBottom: 16,
                      color: "#fbbf24",
                      fontSize: 12,
                    }}
                  >
                    <AlertTriangle size={16} />
                    <span>{newsData.uncertain_notes}</span>
                  </div>
                )}

                {corporateEvents.length > 0 && (
                  <div>
                    <div className="ws-card-header" style={{ marginBottom: 12 }}>
                      <div className="ws-card-title">
                        <Sparkles size={15} color="#2dd4bf" />
                        <span>Important Corporate Events Identified</span>
                      </div>
                      <span className="ws-count-badge">{corporateEvents.length} Events</span>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 10 }}>
                      {corporateEvents.map((evt, idx) => (
                        <div
                          key={idx}
                          style={{
                            padding: 12,
                            background: "rgba(15, 23, 42, 0.6)",
                            border: "1px solid var(--ws-border-glass-subtle)",
                            borderRadius: 8,
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 700,
                                padding: "2px 7px",
                                borderRadius: 4,
                                background: "rgba(45, 212, 191, 0.15)",
                                color: "#2dd4bf",
                                border: "1px solid rgba(45, 212, 191, 0.3)",
                              }}
                            >
                              {evt.category}
                            </span>
                            <span style={{ fontSize: 10, fontWeight: 600, color: getSentimentColor(evt.sentiment) }}>
                              {evt.sentiment}
                            </span>
                          </div>
                          <div style={{ fontSize: 12, fontWeight: 600, color: "var(--ws-text-primary)" }}>
                            {evt.headline}
                          </div>
                          <div style={{ fontSize: 11, color: "var(--ws-text-secondary)", lineHeight: 1.4 }}>
                            <strong style={{ color: "#38bdf8" }}>Business Relevance:</strong> {evt.significance}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </Scroll3DMotionBox>
          )}

          {/* 3. Searchable & Filterable Articles Feed */}
          <Scroll3DMotionBox glowColor="#2dd4bf">
            <div className="ws-glass-card">
              <div className="ws-card-header">
                <div className="ws-card-title">
                  <Newspaper size={16} color="#2dd4bf" />
                  <span>Verified News & Official Disclosures Feed</span>
                </div>
                <span className="ws-count-badge">
                  Showing {filteredArticles.length} of {articles.length}
                </span>
              </div>

              {/* Search & Filter Toolbar */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  marginBottom: 14,
                  flexWrap: "wrap",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    background: "rgba(5, 8, 14, 0.8)",
                    border: "1px solid var(--ws-border-glass-subtle)",
                    borderRadius: 8,
                    padding: "7px 12px",
                    flex: "1 1 240px",
                  }}
                >
                  <Search size={14} color="#94a3b8" />
                  <input
                    type="text"
                    placeholder="Search headlines, keywords, publishers..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    style={{
                      background: "transparent",
                      border: "none",
                      outline: "none",
                      color: "#f8fafc",
                      fontSize: 12,
                      width: "100%",
                    }}
                  />
                </div>

                {availableCategories.length > 0 && (
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    style={{
                      background: "rgba(15, 23, 42, 0.8)",
                      border: "1px solid var(--ws-border-glass-subtle)",
                      borderRadius: 8,
                      color: "#cbd5e1",
                      fontSize: 11,
                      padding: "7px 10px",
                      outline: "none",
                      cursor: "pointer",
                    }}
                  >
                    <option value="ALL">All Categories</option>
                    {availableCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                )}

                {(searchTerm || sentimentFilter !== "ALL" || sourceFilter !== "ALL" || categoryFilter !== "ALL") && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    style={{
                      background: "rgba(239, 68, 68, 0.12)",
                      border: "1px solid rgba(239, 68, 68, 0.3)",
                      color: "#ef4444",
                      borderRadius: 6,
                      fontSize: 11,
                      padding: "6px 10px",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                    }}
                  >
                    <RefreshCw size={11} /> Reset Filters
                  </button>
                )}
              </div>

              {filteredArticles.length === 0 ? (
                <div className="ws-empty-text" style={{ padding: "32px 16px" }}>
                  <AlertCircle size={24} style={{ margin: "0 auto 8px auto", opacity: 0.6 }} />
                  <p style={{ fontWeight: 600 }}>No articles match your active filter</p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    style={{
                      marginTop: 10,
                      background: "rgba(45, 212, 191, 0.15)",
                      border: "1px solid #2dd4bf",
                      color: "#2dd4bf",
                      borderRadius: 6,
                      padding: "5px 12px",
                      fontSize: 11,
                      cursor: "pointer",
                    }}
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {filteredArticles.map((art) => (
                    <div
                      key={art.id}
                      style={{
                        padding: 16,
                        borderRadius: 10,
                        background: art.is_official_announcement
                          ? "rgba(15, 23, 42, 0.75)"
                          : "rgba(5, 8, 14, 0.65)",
                        border: art.is_conflicting
                          ? "1px solid rgba(245, 158, 11, 0.45)"
                          : art.is_official_announcement
                          ? "1px solid rgba(99, 102, 241, 0.35)"
                          : "1px solid var(--ws-border-glass-subtle)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          {art.is_official_announcement ? (
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 700,
                                padding: "2px 8px",
                                borderRadius: 5,
                                textTransform: "uppercase",
                                fontFamily: "var(--ws-font-mono)",
                                background: "rgba(99, 102, 241, 0.18)",
                                color: "#818cf8",
                                border: "1px solid rgba(99, 102, 241, 0.4)",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                              }}
                            >
                              <Building2 size={11} /> Official Disclosure
                            </span>
                          ) : (
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 700,
                                padding: "2px 8px",
                                borderRadius: 5,
                                textTransform: "uppercase",
                                fontFamily: "var(--ws-font-mono)",
                                background: "rgba(56, 189, 248, 0.15)",
                                color: "#38bdf8",
                                border: "1px solid rgba(56, 189, 248, 0.3)",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                              }}
                            >
                              <Newspaper size={11} /> Financial News
                            </span>
                          )}

                          {art.verification_status === "Unconfirmed Rumor" ? (
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 600,
                                padding: "2px 7px",
                                borderRadius: 5,
                                background: "rgba(245, 158, 11, 0.15)",
                                color: "#f59e0b",
                                border: "1px solid rgba(245, 158, 11, 0.3)",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                              }}
                            >
                              <AlertTriangle size={10} /> Unconfirmed
                            </span>
                          ) : (
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 600,
                                padding: "2px 7px",
                                borderRadius: 5,
                                background: "rgba(0, 255, 135, 0.08)",
                                color: "#00ff87",
                                border: "1px solid rgba(0, 255, 135, 0.2)",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 3,
                              }}
                            >
                              <CheckCircle2 size={10} /> Verified
                            </span>
                          )}

                          {art.event_category && (
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 600,
                                padding: "2px 7px",
                                borderRadius: 5,
                                background: "rgba(255, 255, 255, 0.05)",
                                color: "var(--ws-text-secondary)",
                                border: "1px solid rgba(255, 255, 255, 0.1)",
                              }}
                            >
                              {art.event_category}
                            </span>
                          )}
                        </div>

                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: "3px 9px",
                            borderRadius: 6,
                            textTransform: "uppercase",
                            fontFamily: "var(--ws-font-mono)",
                            background: getSentimentBg(art.sentiment),
                            color: getSentimentColor(art.sentiment),
                            border: `1px solid ${getSentimentBorder(art.sentiment)}`,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {art.sentiment} ({art.sentiment_score > 0 ? `+${art.sentiment_score}` : art.sentiment_score})
                        </span>
                      </div>

                      <a
                        href={art.source_url}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          fontSize: 14,
                          fontWeight: 600,
                          color: "var(--ws-text-primary)",
                          textDecoration: "none",
                          display: "inline-flex",
                          alignItems: "flex-start",
                          gap: 6,
                          lineHeight: 1.4,
                        }}
                      >
                        <span>{art.title}</span>
                        <ExternalLink size={13} color="#2dd4bf" style={{ flexShrink: 0, marginTop: 3 }} />
                      </a>

                      <p style={{ fontSize: 12, color: "var(--ws-text-secondary)", margin: "2px 0", lineHeight: 1.5 }}>
                        {art.summary}
                      </p>

                      {art.business_impact && (
                        <div
                          style={{
                            padding: "8px 12px",
                            borderRadius: 6,
                            background: "rgba(45, 212, 191, 0.06)",
                            borderLeft: "3px solid #2dd4bf",
                            fontSize: 11,
                            color: "#cbd5e1",
                            lineHeight: 1.45,
                          }}
                        >
                          <strong style={{ color: "#2dd4bf" }}>Business Relevance:</strong> {art.business_impact}
                        </div>
                      )}

                      {art.keywords && art.keywords.length > 0 && (
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <span style={{ fontSize: 10, color: "var(--ws-text-muted)" }}>Key Signals:</span>
                          {art.keywords.map((kw, kidx) => (
                            <span
                              key={kidx}
                              style={{
                                fontSize: 9,
                                fontFamily: "var(--ws-font-mono)",
                                padding: "1px 6px",
                                borderRadius: 4,
                                background: "rgba(255, 255, 255, 0.05)",
                                color: "var(--ws-text-secondary)",
                                border: "1px solid rgba(255, 255, 255, 0.08)",
                              }}
                            >
                              {kw}
                            </span>
                          ))}
                        </div>
                      )}

                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          fontSize: 11,
                          color: "var(--ws-text-muted)",
                          paddingTop: 6,
                          borderTop: "1px solid rgba(255, 255, 255, 0.05)",
                          flexWrap: "wrap",
                          gap: 8,
                        }}
                      >
                        <span>
                          Publisher: <strong style={{ color: "var(--ws-text-secondary)" }}>{art.publisher}</strong>
                        </span>
                        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                            <Calendar size={11} /> {formatPublishedDate(art.published_date)}
                          </span>
                          <a
                            href={art.source_url}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              color: "#2dd4bf",
                              textDecoration: "none",
                              fontSize: 10,
                              fontWeight: 600,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 3,
                            }}
                          >
                            Read Original ↗
                          </a>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Compliance Disclaimer Footer */}
              <div
                style={{
                  marginTop: 18,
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
                  <strong>Module 5 Research Disclaimer:</strong> This agent analyzes financial news, official disclosures,
                  and contextual sentiment for informational stock research. It does not provide stock price forecasts or
                  investment recommendations.
                </span>
              </div>
            </div>
          </Scroll3DMotionBox>
        </>
      )}
    </AgentPageShell>
  );
}
