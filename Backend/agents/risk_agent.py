"""
Module 6: Risk Analysis Agent
Evaluates historical volatility, maximum drawdown, financial & sector risks,
cross-agent conflicts, missing/outdated data audits, alternative hypothetical scenarios,
and explicit uncertainty/limitation disclosures.
All numerical calculations are performed deterministically in Python/Pandas/NumPy.
"""

from datetime import datetime, timezone
from typing import List, Dict, Any, Optional, Tuple
import numpy as np
import pandas as pd
import yfinance as yf
from agents.schemas import (
    RiskAnalysisOutput,
    CrossAgentDivergence,
    ScenarioAnalysis,
    VolatilityMetrics,
    DrawdownMetrics,
    FundamentalAnalysisOutput,
    TechnicalAnalysisOutput,
    NewsSentimentOutput,
)
from providers.yfinance_provider import COMMON_STOCKS


SECTOR_RISK_TEMPLATES: Dict[str, List[str]] = {
    "Technology": [
        "Rapid generative AI and cloud architecture shifts requiring continuous R&D and talent upskilling.",
        "Enterprise IT budget cyclicality and pricing pressure from global outsourcing and SaaS competitors.",
        "Cross-border data privacy, visa/immigration rules, and evolving AI governance regulations.",
    ],
    "Financial Services": [
        "Net interest margin sensitivity to central bank policy rate cycles and yield-curve shifts.",
        "Credit quality deterioration and non-performing asset (NPA) spikes during economic slowdowns.",
        "Strict RBI/SEC/Basel capital adequacy compliance and fintech competitive disruption.",
    ],
    "Energy": [
        "Commodity price volatility (crude oil, gas, refining spreads) directly impacting quarterly cash flows.",
        "Energy transition policies, carbon taxation, and capital allocation shifts toward renewables.",
        "Geopolitical supply chain disruptions and environmental regulatory compliance costs.",
    ],
    "Healthcare": [
        "Stringent FDA/CDSCO drug approvals, patent expirations, and regulatory pricing caps.",
        "R&D clinical trial failure risk and generic/biosimilar competitive pressure.",
        "Supply-chain disruptions for active pharmaceutical ingredients (APIs) and quality inspections.",
    ],
    "Consumer": [
        "Discretionary demand sensitivity to inflation, rural/urban wage growth, and interest rates.",
        "Raw material / input cost inflation compressing gross margins amid intense brand competition.",
        "Rapid shifts in consumer preferences and e-commerce channel disruption.",
    ],
}


def _safe_float(val: Any) -> Optional[float]:
    if val is None:
        return None
    try:
        f = float(val)
        if np.isnan(f) or np.isinf(f):
            return None
        return f
    except Exception:
        return None


class RiskAnalysisAgent:
    def __init__(self, agent_name: str = "Risk Analysis Agent"):
        self.agent_name = agent_name

    def _compute_volatility_and_drawdown(
        self,
        close: pd.Series,
        company_name: str,
        period: str,
        currency: str,
    ) -> Tuple[VolatilityMetrics, DrawdownMetrics, Optional[float]]:
        """
        Calculates daily returns, daily/annualized volatility (std * sqrt(252)),
        95% daily VaR, and Maximum Drawdown = ((Lowest - Previous Peak) / Previous Peak) * 100.
        """
        close = pd.to_numeric(close, errors="coerce").dropna()
        trading_days = int(len(close))

        if trading_days < 2:
            vol_metrics = VolatilityMetrics(
                daily_volatility_pct=0.0,
                annualized_volatility_pct=0.0,
                volatility_level="Moderate",
                interpretation=(
                    f"Insufficient historical price points ({trading_days} session) over {period} "
                    f"to compute statistically reliable daily return volatility for {company_name}."
                ),
                trading_days_analyzed=trading_days,
            )
            dd_metrics = DrawdownMetrics(
                maximum_drawdown_pct=0.0,
                interpretation="Insufficient closing price history to track peak-to-trough declines.",
            )
            return vol_metrics, dd_metrics, None

        # 1. Daily returns using closing prices
        daily_returns = close.pct_change().dropna()
        daily_std = float(daily_returns.std())
        daily_vol_pct = round(daily_std * 100.0, 3)
        annualized_vol_pct = round(daily_std * np.sqrt(252) * 100.0, 2)
        var_95 = round(1.645 * daily_std * 100.0, 2)

        if annualized_vol_pct >= 45.0:
            vol_level = "Very High"
            vol_desc = "experiences sharp, wide day-to-day price swings indicating elevated short-term turbulence"
        elif annualized_vol_pct >= 30.0:
            vol_level = "High"
            vol_desc = "exhibits above-average daily price fluctuations and heightened return dispersion"
        elif annualized_vol_pct >= 18.0:
            vol_level = "Moderate"
            vol_desc = "shows balanced daily price fluctuations typical of actively traded large/mid-cap equities"
        else:
            vol_level = "Low"
            vol_desc = "demonstrates relatively contained day-to-day price movements and calmer return stability"

        vol_interpretation = (
            f"Across {trading_days} trading sessions ({period}), {company_name} recorded a daily return "
            f"standard deviation of {daily_vol_pct}% (annualized volatility: {annualized_vol_pct}%). "
            f"This indicates {vol_level.lower()} volatility: the stock {vol_desc}."
        )

        vol_metrics = VolatilityMetrics(
            daily_volatility_pct=daily_vol_pct,
            annualized_volatility_pct=annualized_vol_pct,
            volatility_level=vol_level,
            interpretation=vol_interpretation,
            trading_days_analyzed=trading_days,
        )

        # 2. Maximum Drawdown = ((Lowest Value - Previous Peak) / Previous Peak) * 100
        cum_max = close.cummax()
        drawdowns = ((close - cum_max) / cum_max) * 100.0

        trough_idx = drawdowns.idxmin()
        max_dd_pct = round(float(drawdowns.loc[trough_idx]), 2)
        trough_price = round(float(close.loc[trough_idx]), 2)

        # Find the preceding peak that produced this trough
        prior_slice = close.loc[:trough_idx]
        peak_idx = prior_slice.idxmax()
        peak_price = round(float(prior_slice.loc[peak_idx]), 2)

        peak_date = str(peak_idx)[:10]
        trough_date = str(trough_idx)[:10]

        if abs(max_dd_pct) >= 30.0:
            dd_severity = "severe historical downside risk"
        elif abs(max_dd_pct) >= 15.0:
            dd_severity = "notable intermediate pullback risk"
        else:
            dd_severity = "relatively controlled historical downside pressure"

        dd_interpretation = (
            f"From a prior peak of {currency} {peak_price} ({peak_date}) to a subsequent trough of "
            f"{currency} {trough_price} ({trough_date}), the largest peak-to-trough decline was {max_dd_pct}%. "
            f"This reflects {dd_severity} during the {period} window."
        )

        dd_metrics = DrawdownMetrics(
            maximum_drawdown_pct=max_dd_pct,
            peak_price=peak_price,
            peak_date=peak_date,
            trough_price=trough_price,
            trough_date=trough_date,
            interpretation=dd_interpretation,
        )

        return vol_metrics, dd_metrics, var_95

    def _analyze_financial_risks(
        self,
        fundamental_output: Optional[FundamentalAnalysisOutput],
        fin_df: Optional[pd.DataFrame],
        bal_df: Optional[pd.DataFrame],
        cf_df: Optional[pd.DataFrame],
    ) -> Tuple[List[str], List[str]]:
        """
        Inspects financial ratios and multi-year statements for debt, profitability,
        cash flow, liquidity, and operating expense risks. Returns (risks, unconfirmed_notes).
        """
        fin_risks: List[str] = []
        unconfirmed: List[str] = []

        if fundamental_output:
            r = fundamental_output.ratios
            if r.debt_to_equity is not None:
                if r.debt_to_equity > 80.0:
                    fin_risks.append(
                        f"Elevated balance-sheet leverage (Debt-to-Equity: {r.debt_to_equity}%), increasing interest-rate and refinancing exposure."
                    )
            else:
                unconfirmed.append("Debt-to-Equity leverage could not be verified due to missing balance sheet debt/equity fields.")

            if r.current_ratio is not None:
                if r.current_ratio < 1.1:
                    fin_risks.append(
                        f"Tight short-term liquidity with Current Ratio at {r.current_ratio}x (below 1.2x comfort threshold)."
                    )
            else:
                unconfirmed.append("Short-term working capital liquidity (Current Ratio) could not be confirmed due to missing data.")

            if r.operating_margin is not None:
                if r.operating_margin < 8.0:
                    fin_risks.append(
                        f"Compressed operating margins ({r.operating_margin}%), leaving limited earnings cushion against cost shocks."
                    )
            else:
                unconfirmed.append("Operating margin stability could not be confirmed from available filings.")

            if r.pe_ratio is not None and r.pe_ratio > 50.0:
                fin_risks.append(
                    f"Premium valuation multiple (P/E: {r.pe_ratio}x), creating heightened sensitivity to earnings misses."
                )

            hc = fundamental_output.historical_comparison
            if hc.revenue_growth_yoy is not None and hc.revenue_growth_yoy < 0:
                fin_risks.append(
                    f"Declining top-line revenue momentum (YoY Revenue Growth: {hc.revenue_growth_yoy}%)."
                )
            if hc.earnings_growth_yoy is not None and hc.earnings_growth_yoy < 0:
                fin_risks.append(
                    f"Declining profitability with negative YoY earnings growth ({hc.earnings_growth_yoy}%)."
                )
        else:
            unconfirmed.append("Fundamental agent metrics were unavailable; ratio-based solvency checks could not be completed.")

        # Multi-year statement trend checks (debt growth, cash flow contraction, rising OpEx)
        try:
            if bal_df is not None and not bal_df.empty and len(bal_df.columns) >= 2:
                if "Total Debt" in bal_df.index:
                    d_latest = _safe_float(bal_df.loc["Total Debt"].iloc[0])
                    d_prev = _safe_float(bal_df.loc["Total Debt"].iloc[1])
                    if d_latest is not None and d_prev is not None and d_prev > 0:
                        debt_chg = ((d_latest - d_prev) / d_prev) * 100.0
                        if debt_chg > 15.0:
                            fin_risks.append(
                                f"Increasing total debt obligations (+{round(debt_chg, 1)}% YoY on the balance sheet)."
                            )
        except Exception:
            pass

        try:
            if cf_df is not None and not cf_df.empty:
                for cf_key in ["Free Cash Flow", "Operating Cash Flow"]:
                    if cf_key in cf_df.index:
                        cf_vals = [_safe_float(v) for v in cf_df.loc[cf_key].values[:2]]
                        if len(cf_vals) >= 1 and cf_vals[0] is not None and cf_vals[0] < 0:
                            fin_risks.append(f"Negative latest annual {cf_key}, indicating cash burn or heavy capital outlays.")
                        elif len(cf_vals) >= 2 and cf_vals[0] is not None and cf_vals[1] is not None and cf_vals[1] > 0:
                            cf_chg = ((cf_vals[0] - cf_vals[1]) / abs(cf_vals[1])) * 100.0
                            if cf_chg < -15.0:
                                fin_risks.append(
                                    f"Reduced {cf_key} ({round(cf_chg, 1)}% YoY decline), tightening internal cash generation."
                                )
                        break
            else:
                unconfirmed.append("Cash flow contraction risk could not be confirmed because cash flow statements were unavailable.")
        except Exception:
            pass

        try:
            if fin_df is not None and not fin_df.empty and len(fin_df.columns) >= 2:
                if "Total Expenses" in fin_df.index and "Total Revenue" in fin_df.index:
                    exp0 = _safe_float(fin_df.loc["Total Expenses"].iloc[0])
                    exp1 = _safe_float(fin_df.loc["Total Expenses"].iloc[1])
                    rev0 = _safe_float(fin_df.loc["Total Revenue"].iloc[0])
                    rev1 = _safe_float(fin_df.loc["Total Revenue"].iloc[1])
                    if all(x is not None and x > 0 for x in [exp0, exp1, rev0, rev1]):
                        exp_growth = ((exp0 - exp1) / exp1) * 100.0
                        rev_growth = ((rev0 - rev1) / rev1) * 100.0
                        if exp_growth > rev_growth + 2.0:
                            fin_risks.append(
                                f"Operating expenses grew faster (+{round(exp_growth, 1)}%) than revenue (+{round(rev_growth, 1)}%), pressuring margins."
                            )
        except Exception:
            pass

        if not fin_risks:
            if unconfirmed:
                fin_risks.append(
                    "No acute solvency alarms observed in available metrics, though some financial risk checks remain unconfirmed due to missing data."
                )
            else:
                fin_risks.append(
                    "Balance sheet leverage, liquidity, margins, and cash flows appear structurally stable across available periods."
                )

        return fin_risks, unconfirmed

    def _build_sector_risks(self, sector: Optional[str], industry: Optional[str], exchange: str) -> List[str]:
        """Generates sector-aware risks covering regulation, competition, demand, macro, and technology."""
        sector_str = (sector or "").strip()
        for key, items in SECTOR_RISK_TEMPLATES.items():
            if key.lower() in sector_str.lower() or (industry and key.lower() in industry.lower()):
                return items + [
                    f"Macroeconomic, interest-rate, and FX conditions affecting {exchange}-listed {sector_str or key} equities."
                ]

        return [
            f"Changes in government regulations, tax policies, and compliance mandates affecting {sector_str or exchange} companies.",
            "Intensifying market competition and pricing pressure impacting customer retention and market share.",
            "Shifts in customer demand and macroeconomic cycles affecting {0} capital flows.".format(exchange),
            "Technological disruption requiring sustained capital investment to avoid business-model obsolescence.",
        ]

    def _detect_cross_agent_conflicts(
        self,
        fundamental_output: Optional[FundamentalAnalysisOutput],
        technical_output: Optional[TechnicalAnalysisOutput],
        news_output: Optional[NewsSentimentOutput],
    ) -> CrossAgentDivergence:
        """
        Compares Fundamental, Technical, and News & Sentiment outputs without forcing agreement.
        Reports all divergences and explains why they matter.
        """
        conflicts: List[str] = []
        primary_type = None
        severity = "None"

        if technical_output and fundamental_output:
            tech_trend = technical_output.indicators_summary.primary_trend
            tech_bullish = "Bullish" in tech_trend or technical_output.overall_technical_score >= 62
            tech_bearish = "Bearish" in tech_trend or technical_output.overall_technical_score <= 38

            fund_weak = fundamental_output.overall_fundamental_score < 48 or fundamental_output.rating in ["Caution", "Weak"]
            fund_strong = fundamental_output.overall_fundamental_score >= 68 or fundamental_output.rating in ["Strong", "Healthy"]

            if tech_bullish and fund_weak:
                conflicts.append(
                    f"Technical vs Fundamental Conflict: Technical Agent shows {tech_trend} momentum "
                    f"({technical_output.overall_technical_score}/100), whereas Fundamental Agent rates financial health "
                    f"as {fundamental_output.rating} ({fundamental_output.overall_fundamental_score}/100). "
                    f"Upward price momentum lacks strong earnings/solvency backing (bull-trap risk)."
                )
                primary_type = primary_type or "Technical-Fundamental Divergence (Bull Trap Risk)"
                severity = "High"
            elif tech_bearish and fund_strong:
                conflicts.append(
                    f"Technical vs Fundamental Conflict: Fundamental Agent rates financial health as "
                    f"{fundamental_output.rating} ({fundamental_output.overall_fundamental_score}/100), while Technical Agent "
                    f"signals {tech_trend}. Price weakness may reflect short-term market rotation or sector headwinds despite solid financials."
                )
                primary_type = primary_type or "Valuation-Momentum Disconnect"
                if severity == "None":
                    severity = "Medium"

        if technical_output and news_output:
            tech_trend = technical_output.indicators_summary.primary_trend
            tech_bullish = "Bullish" in tech_trend or technical_output.overall_technical_score >= 62
            tech_bearish = "Bearish" in tech_trend or technical_output.overall_technical_score <= 38
            news_label = news_output.overall_sentiment_label

            if tech_bullish and news_label == "Bearish":
                conflicts.append(
                    f"Technical vs News Conflict: Technical indicators show {tech_trend} price action, "
                    f"but News Agent reports Bearish sentiment (score: {news_output.average_sentiment_score}). "
                    f"Negative headlines could trigger sudden reversals."
                )
                primary_type = primary_type or "Sentiment-Price Momentum Disconnect"
                if severity == "None":
                    severity = "Medium"
            elif tech_bearish and news_label == "Bullish":
                conflicts.append(
                    f"Technical vs News Conflict: News sentiment is Bullish ({news_output.average_sentiment_score}), "
                    f"yet Technical Agent observes {tech_trend} price action. Market prices have not yet confirmed positive headlines."
                )
                primary_type = primary_type or "Price Lagging Positive Sentiment"
                if severity == "None":
                    severity = "Low"

        if fundamental_output and news_output:
            fund_strong = fundamental_output.overall_fundamental_score >= 68 or fundamental_output.rating in ["Strong", "Healthy"]
            fund_weak = fundamental_output.overall_fundamental_score < 48 or fundamental_output.rating in ["Caution", "Weak"]
            news_label = news_output.overall_sentiment_label

            if fund_strong and news_label == "Bearish":
                conflicts.append(
                    f"Fundamental vs News Conflict: Fundamental Agent reports {fundamental_output.rating} financials, "
                    f"while News Agent flags Bearish headlines. Reputational, legal, or near-term guidance concerns may weigh on valuation."
                )
                primary_type = primary_type or "Fundamental-News Sentiment Divergence"
                if severity == "None":
                    severity = "Medium"
            elif fund_weak and news_label == "Bullish":
                conflicts.append(
                    f"Fundamental vs News Conflict: News sentiment is Bullish, contrasting with {fundamental_output.rating} fundamental metrics. "
                    f"Optimistic headlines should be weighed cautiously against underlying financial ratios."
                )
                primary_type = primary_type or "Headline Optimism vs Weak Fundamentals"
                if severity == "None":
                    severity = "Medium"

        if news_output and news_output.conflicting_reports_flag:
            conflicts.append(
                f"Internal News Narrative Conflict: {news_output.conflicting_notes or 'Simultaneous positive and negative media narratives detected.'}"
            )
            primary_type = primary_type or "Polarized News Narratives"
            if severity == "None":
                severity = "Low"

        has_conflict = len(conflicts) > 0
        description = " | ".join(conflicts) if has_conflict else None

        return CrossAgentDivergence(
            has_conflict=has_conflict,
            conflict_type=primary_type,
            description=description,
            severity=severity,
            conflicts_list=conflicts,
        )

    def _audit_missing_or_outdated_info(
        self,
        period: str,
        trading_days: int,
        fundamental_output: Optional[FundamentalAnalysisOutput],
        news_output: Optional[NewsSentimentOutput],
        unconfirmed_fin_checks: List[str],
    ) -> List[str]:
        """Identifies missing financial fields, incomplete OHLCV, outdated statements, and unverified/stale news."""
        issues: List[str] = []

        # 1. Incomplete historical price data check
        expected_min_days = {"1mo": 15, "3mo": 45, "6mo": 100, "1y": 210, "5y": 1000}.get(period, 80)
        if trading_days == 0:
            issues.append(f"Historical OHLCV price data was empty for the {period} period.")
        elif trading_days < expected_min_days:
            issues.append(
                f"Incomplete historical stock price data: retrieved {trading_days} trading days for {period} (expected ~{expected_min_days}+)."
            )

        # 2. Missing financial ratios
        if fundamental_output and fundamental_output.missing_data_fields:
            issues.append(
                f"Missing fundamental provider fields: {', '.join(fundamental_output.missing_data_fields)}."
            )
        issues.extend(unconfirmed_fin_checks)

        # 3. Outdated financial statements check
        if fundamental_output and fundamental_output.historical_comparison.period_labels:
            latest_label = fundamental_output.historical_comparison.period_labels[-1]
            try:
                stmt_dt = datetime.strptime(latest_label[:10], "%Y-%m-%d").replace(tzinfo=timezone.utc)
                age_days = (datetime.now(timezone.utc) - stmt_dt).days
                if age_days > 200:
                    issues.append(
                        f"Potentially outdated annual financial statement: latest reported period is {latest_label[:10]} ({age_days} days ago)."
                    )
            except Exception:
                pass
        else:
            issues.append("Historical annual financial statement period labels were unavailable to verify recency.")

        # 4. News freshness, missing links/dates, and unverified rumors
        if news_output and news_output.articles:
            missing_links = sum(1 for a in news_output.articles if not a.source_url)
            missing_dates = sum(1 for a in news_output.articles if not a.published_date)
            unverified_cnt = sum(1 for a in news_output.articles if a.verification_status == "Unconfirmed Rumor")
            stale_cnt = 0
            now_utc = datetime.now(timezone.utc)
            for a in news_output.articles:
                try:
                    pub_dt = datetime.fromisoformat(a.published_date.replace("Z", "+00:00"))
                    if pub_dt.tzinfo is None:
                        pub_dt = pub_dt.replace(tzinfo=timezone.utc)
                    if (now_utc - pub_dt).days > 30:
                        stale_cnt += 1
                except Exception:
                    pass

            if missing_links > 0:
                issues.append(f"{missing_links} news item(s) lacked direct original source URLs.")
            if missing_dates > 0:
                issues.append(f"{missing_dates} news item(s) lacked verified publication timestamps.")
            if stale_cnt > 0:
                issues.append(f"{stale_cnt} news article(s) are older than 30 days and may not reflect current catalysts.")
            if unverified_cnt > 0:
                issues.append(f"{unverified_cnt} speculative/unconfirmed report(s) flagged; cannot be independently verified.")
        elif news_output is None:
            issues.append("News & Sentiment Agent output was unavailable during risk audit.")

        return issues

    def analyze(
        self,
        ticker: str,
        exchange: str = "NSE",
        period: str = "6mo",
        fundamental_output: Optional[FundamentalAnalysisOutput] = None,
        technical_output: Optional[TechnicalAnalysisOutput] = None,
        news_output: Optional[NewsSentimentOutput] = None,
        ohlcv_df: Optional[pd.DataFrame] = None,
    ) -> RiskAnalysisOutput:
        clean_ticker = ticker.strip().upper()
        if exchange in ["NSE", "BSE"] and not (clean_ticker.endswith(".NS") or clean_ticker.endswith(".BO")):
            full_ticker = f"{clean_ticker}.NS" if exchange == "NSE" else f"{clean_ticker}.BO"
        else:
            full_ticker = clean_ticker

        matched_stock = next((s for s in COMMON_STOCKS if s["ticker"].upper() == full_ticker.upper()), None)
        currency = (
            (fundamental_output.currency if fundamental_output else None)
            or (technical_output.currency if technical_output else None)
            or (matched_stock["currency"] if matched_stock else None)
            or ("INR" if exchange in ["NSE", "BSE"] else "USD")
        )
        company_name = (
            (fundamental_output.company_name if fundamental_output else None)
            or (news_output.company_name if news_output else None)
            or (matched_stock["name"] if matched_stock else None)
            or clean_ticker
        )

        # Retrieve historical OHLCV from Module 2 / yfinance if not supplied
        yf_ticker = yf.Ticker(full_ticker)
        df = ohlcv_df
        if df is None or df.empty:
            try:
                df = yf_ticker.history(period=period)
            except Exception:
                df = pd.DataFrame()
            if df is None or df.empty:
                try:
                    df = yf.download(full_ticker, period=period, interval="1d", progress=False)
                except Exception:
                    df = pd.DataFrame()

        if isinstance(df.columns, pd.MultiIndex):
            df.columns = df.columns.get_level_values(0)

        close_series = df["Close"] if (df is not None and not df.empty and "Close" in df.columns) else pd.Series(dtype=float)

        # Fallback if OHLCV empty but Technical output has chart_series
        if close_series.empty and technical_output and technical_output.chart_series:
            close_series = pd.Series(
                [p.close for p in technical_output.chart_series],
                index=[p.date for p in technical_output.chart_series],
            )

        # 1 & 2. Historical Volatility & Maximum Drawdown
        vol_metrics, dd_metrics, var_95 = self._compute_volatility_and_drawdown(
            close_series, company_name, period, currency
        )
        volatility = vol_metrics.annualized_volatility_pct
        max_dd = dd_metrics.maximum_drawdown_pct

        # Fetch statements & sector metadata safely for financial & sector risk inspection
        sector = None
        industry = None
        fin_df = None
        bal_df = None
        cf_df = None
        try:
            info = yf_ticker.info or {}
            sector = info.get("sector")
            industry = info.get("industry")
        except Exception:
            pass
        try:
            fin_df = yf_ticker.financials
            bal_df = yf_ticker.balance_sheet
            cf_df = yf_ticker.cashflow
        except Exception:
            pass

        # 3. Financial & Sector Risks
        fin_risks, unconfirmed_fin_checks = self._analyze_financial_risks(
            fundamental_output, fin_df, bal_df, cf_df
        )
        sector_risks = self._build_sector_risks(sector, industry, exchange)

        # 4. Cross-Agent Conflict Detection
        cross_agent = self._detect_cross_agent_conflicts(
            fundamental_output, technical_output, news_output
        )

        # 5. Missing or Outdated Information Audit
        missing_or_outdated = self._audit_missing_or_outdated_info(
            period, vol_metrics.trading_days_analyzed, fundamental_output, news_output, unconfirmed_fin_checks
        )

        # 6. Alternative Hypothetical Scenarios (Positive, Uncertain/Mixed, Negative)
        rev_yoy = fundamental_output.historical_comparison.revenue_growth_yoy if fundamental_output else None
        op_margin = fundamental_output.ratios.operating_margin if fundamental_output else None
        trend_label = technical_output.indicators_summary.primary_trend if technical_output else "Sideways"

        bull_case = (
            f"Positive Scenario (Hypothetical): {company_name} sustains top-line expansion"
            f"{f' (building on {rev_yoy}% YoY revenue growth)' if rev_yoy is not None else ''}, "
            f"maintains or expands operating profitability"
            f"{f' (currently {op_margin}%)' if op_margin is not None else ''}, keeps debt contained, "
            f"and benefits from supportive sector demand and aligned technical momentum."
        )
        base_case = (
            f"Uncertain / Mixed Scenario (Hypothetical): {company_name} exhibits {trend_label.lower()} technical signals "
            f"paired with mixed financial catalysts and {vol_metrics.volatility_level.lower()} price volatility ({volatility}% annualized), "
            f"leading to range-bound consolidation as conflicting market narratives resolve."
        )
        bear_case = (
            f"Negative Scenario (Hypothetical): Revenue growth slows, operating expenses or debt burdens rise, "
            f"or adverse sector/regulatory developments trigger a drawdown exceeding the observed historical "
            f"maximum of {max_dd}%."
        )
        scenarios = ScenarioAnalysis(
            bull_case=bull_case,
            base_case=base_case,
            bear_case=bear_case,
        )

        # 7. Known Facts vs Uncertainty & Limitations
        known_facts = [
            f"Validated {vol_metrics.trading_days_analyzed} trading sessions over {period}: annualized volatility is {volatility}% and maximum drawdown is {max_dd}%.",
        ]
        if fundamental_output:
            known_facts.append(
                f"Fundamental Agent rated {company_name} as '{fundamental_output.rating}' ({fundamental_output.overall_fundamental_score}/100)."
            )
        if technical_output:
            known_facts.append(
                f"Technical Agent observed '{technical_output.indicators_summary.primary_trend}' trend with RSI-14 at {technical_output.indicators_summary.rsi_14}."
            )
        if news_output:
            known_facts.append(
                f"News Agent analyzed {news_output.total_articles_analyzed} articles with '{news_output.overall_sentiment_label}' overall sentiment."
            )

        limitations = [
            f"Historical volatility ({volatility}%) and maximum drawdown ({max_dd}%) over {period} describe past price behavior and cannot guarantee future returns.",
            "News sentiment reflects available headlines and may not capture institutional order flow or sudden market reactions.",
            "External macroeconomic shocks, interest-rate surprises, or unexpected regulatory changes cannot be predicted from historical data.",
        ]
        if cross_agent.has_conflict:
            limitations.append(
                "Specialized agents produced conflicting signals; disagreement is preserved for balanced judgment rather than forced into consensus."
            )
        for item in missing_or_outdated[:3]:
            if item not in limitations:
                limitations.append(item)

        # 8. Composite Risk Score (0 = Lowest Risk, 100 = Highest Risk)
        risk_score = 22.0
        risk_score += min(30.0, volatility * 0.65)
        risk_score += min(25.0, abs(max_dd) * 0.65)
        if cross_agent.has_conflict:
            risk_score += 14.0 if cross_agent.severity == "High" else (8.0 if cross_agent.severity == "Medium" else 4.0)
        if any("Elevated" in r or "Declining" in r or "Negative" in r or "Tight" in r for r in fin_risks):
            risk_score += min(12.0, len(fin_risks) * 4.0)
        if len(missing_or_outdated) >= 3:
            risk_score += 4.0

        risk_score = max(10.0, min(95.0, round(risk_score, 1)))

        if risk_score >= 70.0:
            risk_level = "High"
        elif risk_score >= 50.0:
            risk_level = "Elevated"
        elif risk_score >= 32.0:
            risk_level = "Moderate"
        else:
            risk_level = "Low"

        summary = (
            f"Overall risk level for {company_name} ({clean_ticker}) is evaluated as {risk_level} "
            f"(Risk Score: {risk_score}/100). Historical annualized volatility is {volatility}% "
            f"({vol_metrics.volatility_level}, daily std: {vol_metrics.daily_volatility_pct}%), with a "
            f"maximum peak-to-trough drawdown of {max_dd}%. "
            f"{'Cross-agent conflicts detected: ' + cross_agent.conflict_type + '. ' if cross_agent.has_conflict else 'No critical cross-agent discrepancies detected. '}"
            f"{len(missing_or_outdated)} data completeness/recency note(s) logged."
        )

        return RiskAnalysisOutput(
            ticker=clean_ticker,
            company_name=company_name,
            sector=sector,
            currency=currency,
            historical_volatility_pct=volatility,
            daily_volatility_pct=vol_metrics.daily_volatility_pct,
            volatility_details=vol_metrics,
            maximum_drawdown_pct=max_dd,
            drawdown_details=dd_metrics,
            var_95_daily_pct=var_95,
            financial_risks=fin_risks,
            sector_risks=sector_risks,
            cross_agent_divergence=cross_agent,
            scenarios=scenarios,
            missing_or_outdated_info=missing_or_outdated,
            known_facts=known_facts,
            data_limitations=limitations,
            overall_risk_level=risk_level,
            risk_score=risk_score,
            summary_explanation=summary,
        )
