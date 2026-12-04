import { TrendingUp, Activity, Radio, ShieldAlert } from "lucide-react";

export const AGENTS_META = [
  {
    id: "fundamental",
    number: "01",
    name: "Fundamental Analysis Agent",
    shortName: "Fundamental",
    icon: TrendingUp,
    role: "Financial Statements & Valuation",
    color: "#00ff87",
    rgb: "0, 255, 135",
    tag: "Agent #1",
    layerName: "01 // FUNDAMENTAL VALUATION & BALANCE SHEET",
    standbyDescription:
      "Evaluates balance sheets, cash flow ratios, profitability margins, and enterprise valuation multiples.",
    capabilities: [
      "13 Valuation & Solvency Ratios",
      "YoY Revenue & Earnings Trends",
      "Annual & Quarterly Statements",
    ],
  },
  {
    id: "technical",
    number: "02",
    name: "Technical Analysis Agent",
    shortName: "Technical",
    icon: Activity,
    role: "Price Action & Momentum Signals",
    color: "#00e5ff",
    rgb: "0, 229, 255",
    tag: "Agent #2",
    layerName: "02 // TECHNICAL PRICE ACTION & MOMENTUM SIGNALS",
    standbyDescription:
      "Synthesizes OHLCV trendlines, moving averages (SMA/EMA), RSI-14, MACD, and market volume structures.",
    capabilities: [
      "Interactive OHLCV & Volume",
      "SMA 5/20/50 & EMA 12/26",
      "RSI-14 & MACD Oscillators",
    ],
  },
  {
    id: "sentiment",
    number: "03",
    name: "News & Sentiment Agent",
    shortName: "News & Sentiment",
    icon: Radio,
    role: "Market Mood & Macro Feeds",
    color: "#2dd4bf",
    rgb: "45, 212, 191",
    tag: "Agent #3",
    layerName: "03 // NEWS HEADLINES & REGULATORY MACRO SENTIMENT",
    standbyDescription:
      "Aggregates real-time news headlines, official disclosures, corporate events, and contextual NLP sentiment.",
    capabilities: [
      "Official Disclosures vs News",
      "Conflicting Report Detection",
      "Corporate Event Intelligence",
    ],
  },
  {
    id: "risk",
    number: "04",
    name: "Risk Management Agent",
    shortName: "Risk Audit",
    icon: ShieldAlert,
    role: "Volatility & Drawdown Protection",
    color: "#f59e0b",
    rgb: "245, 158, 11",
    tag: "Agent #4",
    layerName: "04 // VOLATILITY DRAWDOWN & RISK AUDIT",
    standbyDescription:
      "Cross-checks drawdown limits, 95% Daily VaR, cross-agent divergence conflicts, and Bull/Base/Bear scenarios.",
    capabilities: [
      "Max Drawdown & 95% VaR",
      "Cross-Agent Conflict Audit",
      "Bull / Base / Bear Scenarios",
    ],
  },
];

export const AGENT_BY_ID = Object.fromEntries(AGENTS_META.map((a) => [a.id, a]));
