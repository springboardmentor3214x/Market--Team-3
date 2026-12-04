"""
Fundamental Analysis Agent
Responsible for analyzing revenue, earnings, profitability, debt/stability,
valuation ratios (P/E, P/B, ROE), historical comparisons, and identifying missing data.
Includes resilient fallback calculation from financial statements & fast_info
when Yahoo Finance quoteSummary (.info) is throttled in cloud environments.
"""

from typing import Dict, Any, List, Optional
import yfinance as yf
import pandas as pd
import numpy as np
from agents.schemas import (
    FundamentalAnalysisOutput,
    FinancialRatios,
    HistoricalPerformanceComparison,
)
from providers.yfinance_provider import COMMON_STOCKS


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


def _extract_latest_row(df: Optional[pd.DataFrame], keys: List[str]) -> Optional[float]:
    """Finds the first matching row key in a financial statement DataFrame and returns its latest non-null value."""
    if df is None or df.empty:
        return None
    for key in keys:
        if key in df.index:
            series = df.loc[key]
            for val in series.values:
                f = _safe_float(val)
                if f is not None:
                    return f
    return None


class FundamentalAnalysisAgent:
    def __init__(self, agent_name: str = "Fundamental Analysis Agent"):
        self.agent_name = agent_name

    def analyze(self, ticker: str, exchange: str = "NSE") -> FundamentalAnalysisOutput:
        clean_ticker = ticker.strip().upper()
        if exchange in ["NSE", "BSE"] and not (clean_ticker.endswith(".NS") or clean_ticker.endswith(".BO")):
            full_ticker = f"{clean_ticker}.NS" if exchange == "NSE" else f"{clean_ticker}.BO"
        else:
            full_ticker = clean_ticker

        yf_ticker = yf.Ticker(full_ticker)
        try:
            info = yf_ticker.info or {}
        except Exception:
            info = {}

        # Fast-info fallback (works reliably even when quoteSummary .info is throttled)
        fast_market_cap = None
        fast_price = None
        fast_shares = None
        fast_currency = None
        try:
            fi = yf_ticker.fast_info
            if fi:
                fast_market_cap = _safe_float(fi.get("marketCap"))
                fast_price = _safe_float(fi.get("lastPrice"))
                fast_shares = _safe_float(fi.get("shares"))
                try:
                    fast_currency = fi.get("currency")
                except Exception:
                    fast_currency = None
        except Exception:
            pass

        matched_stock = next((s for s in COMMON_STOCKS if s["ticker"].upper() == full_ticker.upper()), None)
        company_name = (
            info.get("longName")
            or info.get("shortName")
            or (matched_stock["name"] if matched_stock else None)
            or clean_ticker
        )
        currency = info.get("currency") or fast_currency or ("INR" if exchange in ["NSE", "BSE"] else "USD")
        market_cap = _safe_float(info.get("marketCap")) or fast_market_cap
        if market_cap is None and fast_price and fast_shares:
            market_cap = fast_price * fast_shares

        # Fetch statements once for both historical trends and ratio fallbacks
        fin = None
        q_fin = None
        bal = None
        cf = None
        try:
            fin = yf_ticker.financials
        except Exception:
            pass
        try:
            q_fin = yf_ticker.quarterly_financials
        except Exception:
            pass
        try:
            bal = yf_ticker.balance_sheet
        except Exception:
            pass
        try:
            cf = yf_ticker.cashflow
        except Exception:
            pass

        # Extract statement-level values for ratio fallbacks
        # Prefer TTM from 4 quarters if available, else latest annual
        def _ttm_or_annual(keys: List[str]) -> Optional[float]:
            if q_fin is not None and not q_fin.empty:
                for key in keys:
                    if key in q_fin.index:
                        vals = [_safe_float(v) for v in list(q_fin.loc[key].values)[:4]]
                        valid = [v for v in vals if v is not None]
                        if len(valid) == 4:
                            return sum(valid)
            return _extract_latest_row(fin, keys)

        total_revenue = _ttm_or_annual(["Total Revenue", "Operating Revenue", "Revenue"])
        cost_of_rev = _ttm_or_annual(["Cost Of Revenue", "Reconciled Cost Of Revenue"])
        gross_profit = _ttm_or_annual(["Gross Profit"])
        if gross_profit is None and total_revenue is not None and cost_of_rev is not None:
            gross_profit = total_revenue - cost_of_rev

        operating_income = _ttm_or_annual(
            ["Operating Income", "Total Operating Income As Reported", "EBIT"]
        )
        net_income = _ttm_or_annual(
            ["Net Income", "Net Income Common Stockholders", "Net Income Continuous Operations"]
        )
        ebitda = _ttm_or_annual(["EBITDA", "Normalized EBITDA"])
        if ebitda is None and operating_income is not None:
            dep = _ttm_or_annual(["Reconciled Depreciation", "Depreciation And Amortization"])
            if dep is not None:
                ebitda = operating_income + abs(dep)

        stockholders_equity = _extract_latest_row(
            bal, ["Stockholders Equity", "Common Stock Equity", "Total Equity Gross Minority Interest"]
        )
        total_assets = _extract_latest_row(bal, ["Total Assets"])
        total_debt = _extract_latest_row(bal, ["Total Debt", "Long Term Debt And Capital Lease Obligation"])
        if total_debt is None and bal is not None and not bal.empty:
            # If balance sheet exists without explicit Total Debt line, check short + long term debt
            lt = _extract_latest_row(bal, ["Long Term Debt"]) or 0.0
            st = _extract_latest_row(bal, ["Current Debt", "Current Debt And Capital Lease Obligation"]) or 0.0
            total_debt = lt + st

        current_assets = _extract_latest_row(bal, ["Current Assets"])
        current_liabilities = _extract_latest_row(bal, ["Current Liabilities"])
        inventory = _extract_latest_row(bal, ["Inventory"]) or 0.0
        cash_equiv = _extract_latest_row(
            bal,
            [
                "Cash And Cash Equivalents",
                "Cash Cash Equivalents And Short Term Investments",
                "Cash Equivalents",
            ],
        )

        # Dividend yield fallback from recent 12-month dividends or cashflow
        fallback_div_yield = None
        try:
            divs = yf_ticker.dividends
            if divs is not None and not divs.empty and fast_price and fast_price > 0:
                cutoff = pd.Timestamp.now(tz=divs.index.tz) - pd.Timedelta(days=365)
                recent_divs = divs[divs.index >= cutoff]
                if not recent_divs.empty:
                    annual_div = float(recent_divs.sum())
                    if annual_div > 0:
                        fallback_div_yield = round((annual_div / fast_price) * 100.0, 2)
        except Exception:
            pass
        if fallback_div_yield is None and market_cap and market_cap > 0:
            div_paid = _extract_latest_row(cf, ["Cash Dividends Paid", "Common Stock Dividend Paid"])
            if div_paid is not None and div_paid != 0:
                fallback_div_yield = round((abs(div_paid) / market_cap) * 100.0, 2)

        # 1. Financial Ratios Extraction (info first, then computed fallbacks)
        missing_fields: List[str] = []

        def get_val(key: str, multiplier: float = 1.0, fallback: Optional[float] = None) -> Optional[float]:
            val = _safe_float(info.get(key))
            if val is not None:
                return round(val * multiplier, 2)
            if fallback is not None and not (np.isnan(fallback) or np.isinf(fallback)):
                return round(float(fallback), 2)
            missing_fields.append(key)
            return None

        fb_ev_ebitda = None
        # Adjust statement-to-market_cap currency mismatch (e.g. INFY reports financials in USD while market_cap is in INR)
        fin_currency = info.get("financialCurrency")
        fx_rate = 1.0
        needs_fx = False
        if fin_currency and currency and fin_currency != currency:
            needs_fx = True
        elif (
            not fin_currency
            and currency == "INR"
            and market_cap
            and total_revenue
            and total_revenue > 0
            and (market_cap / total_revenue) > 75
            and total_revenue < 1e11
        ):
            fin_currency = "USD"
            needs_fx = True

        if needs_fx and fin_currency and currency:
            try:
                fx_val = _safe_float(yf.Ticker(f"{fin_currency}{currency}=X").fast_info.get("lastPrice"))
                if fx_val and fx_val > 0:
                    fx_rate = fx_val
            except Exception:
                fx_rate = 85.0 if (fin_currency == "USD" and currency == "INR") else 1.0

        adj_net_income = (net_income * fx_rate) if net_income is not None else None
        adj_equity = (stockholders_equity * fx_rate) if stockholders_equity is not None else None
        adj_debt = (total_debt * fx_rate) if total_debt is not None else 0.0
        adj_cash = (cash_equiv * fx_rate) if cash_equiv is not None else 0.0
        adj_ebitda = (ebitda * fx_rate) if ebitda is not None else None

        fb_pe = (market_cap / adj_net_income) if (market_cap and adj_net_income and adj_net_income > 0) else None
        fb_pb = (
            (market_cap / adj_equity)
            if (market_cap and adj_equity and adj_equity > 0)
            else None
        )
        fb_roe = (
            ((net_income / stockholders_equity) * 100.0)
            if (net_income is not None and stockholders_equity and stockholders_equity > 0)
            else None
        )
        fb_roa = (
            ((net_income / total_assets) * 100.0)
            if (net_income is not None and total_assets and total_assets > 0)
            else None
        )
        fb_dte = (
            ((total_debt / stockholders_equity) * 100.0)
            if (total_debt is not None and stockholders_equity and stockholders_equity > 0)
            else None
        )
        fb_curr = (
            (current_assets / current_liabilities)
            if (current_assets is not None and current_liabilities and current_liabilities > 0)
            else None
        )
        fb_quick = (
            ((current_assets - inventory) / current_liabilities)
            if (current_assets is not None and current_liabilities and current_liabilities > 0)
            else None
        )
        fb_gross = (
            ((gross_profit / total_revenue) * 100.0)
            if (gross_profit is not None and total_revenue and total_revenue > 0)
            else None
        )
        fb_op = (
            ((operating_income / total_revenue) * 100.0)
            if (operating_income is not None and total_revenue and total_revenue > 0)
            else None
        )
        fb_net = (
            ((net_income / total_revenue) * 100.0)
            if (net_income is not None and total_revenue and total_revenue > 0)
            else None
        )
        fb_ev_ebitda = (
            ((market_cap + adj_debt - adj_cash) / adj_ebitda)
            if (market_cap and adj_ebitda and adj_ebitda > 0)
            else None
        )

        pe_ratio = get_val("trailingPE", fallback=fb_pe)
        forward_pe = get_val("forwardPE")
        pb_ratio = get_val("priceToBook", fallback=fb_pb)
        roe = get_val("returnOnEquity", 100.0, fallback=fb_roe)
        roa = get_val("returnOnAssets", 100.0, fallback=fb_roa)
        debt_to_equity = get_val("debtToEquity", fallback=fb_dte)
        current_ratio = get_val("currentRatio", fallback=fb_curr)
        quick_ratio = get_val("quickRatio", fallback=fb_quick)
        gross_margin = get_val("grossMargins", 100.0, fallback=fb_gross)
        operating_margin = get_val("operatingMargins", 100.0, fallback=fb_op)
        net_margin = get_val("profitMargins", 100.0, fallback=fb_net)

        raw_div = _safe_float(info.get("dividendYield"))
        if raw_div is not None:
            dividend_yield = round(raw_div * 100.0, 2) if raw_div < 1.0 else round(raw_div, 2)
        elif fallback_div_yield is not None:
            dividend_yield = fallback_div_yield
        else:
            missing_fields.append("dividendYield")
            dividend_yield = None

        ev_to_ebitda = get_val("enterpriseToEbitda", fallback=fb_ev_ebitda)
        if ev_to_ebitda is not None and needs_fx and fb_ev_ebitda is not None and ev_to_ebitda > 200:
            ev_to_ebitda = round(fb_ev_ebitda, 2)

        ratios = FinancialRatios(
            pe_ratio=pe_ratio,
            forward_pe=forward_pe,
            pb_ratio=pb_ratio,
            roe=roe,
            roa=roa,
            debt_to_equity=debt_to_equity,
            current_ratio=current_ratio,
            quick_ratio=quick_ratio,
            gross_margin=gross_margin,
            operating_margin=operating_margin,
            net_margin=net_margin,
            dividend_yield=dividend_yield,
            ev_to_ebitda=ev_to_ebitda,
        )

        # 2. Historical Performance Comparison (Annual Financials)
        period_labels = []
        rev_trend = []
        net_inc_trend = []
        rev_growth = None
        earnings_growth = None

        try:
            if fin is not None and not fin.empty:
                cols = list(fin.columns)[:4]  # Up to last 4 years
                for col in reversed(cols):
                    date_str = str(col)[:10]
                    period_labels.append(date_str)

                    rev_val = None
                    for key in ["Total Revenue", "Operating Revenue", "Revenue"]:
                        if key in fin.index:
                            rev_val = fin.loc[key, col]
                            break
                    rev_trend.append(float(rev_val) if pd.notna(rev_val) else None)

                    net_val = None
                    for key in ["Net Income", "Net Income Common Stockholders"]:
                        if key in fin.index:
                            net_val = fin.loc[key, col]
                            break
                    net_inc_trend.append(float(net_val) if pd.notna(net_val) else None)

                valid_revs = [r for r in rev_trend if r is not None]
                if len(valid_revs) >= 2 and valid_revs[-2] > 0:
                    rev_growth = round(((valid_revs[-1] - valid_revs[-2]) / valid_revs[-2]) * 100.0, 2)

                valid_nets = [n for n in net_inc_trend if n is not None]
                if len(valid_nets) >= 2 and valid_nets[-2] != 0:
                    earnings_growth = round(((valid_nets[-1] - valid_nets[-2]) / abs(valid_nets[-2])) * 100.0, 2)
        except Exception:
            pass

        comparison = HistoricalPerformanceComparison(
            period_labels=period_labels,
            revenue_trend=rev_trend,
            net_income_trend=net_inc_trend,
            revenue_growth_yoy=rev_growth,
            earnings_growth_yoy=earnings_growth,
        )

        # 3. Profitability Assessment
        profitability_points = []
        if operating_margin is not None:
            if operating_margin >= 20.0:
                profitability_points.append(f"Strong operating efficiency with {operating_margin}% operating margin.")
            elif operating_margin >= 10.0:
                profitability_points.append(f"Healthy operating margin of {operating_margin}%.")
            elif operating_margin > 0:
                profitability_points.append(f"Modest operating margin of {operating_margin}%.")
            else:
                profitability_points.append(f"Operating losses observed (margin: {operating_margin}%).")

        if roe is not None:
            if roe >= 20.0:
                profitability_points.append(f"Superior capital allocation demonstrated by an ROE of {roe}%.")
            elif roe >= 12.0:
                profitability_points.append(f"Solid return on equity at {roe}%.")
            else:
                profitability_points.append(f"Subdued equity return rate of {roe}%.")

        profitability_assessment = " ".join(profitability_points) or "Profitability metrics partially unavailable."

        # 4. Debt & Solvency Assessment
        debt_points = []
        if debt_to_equity is not None:
            if debt_to_equity < 30.0:
                debt_points.append(f"Low balance-sheet leverage (Debt/Equity: {debt_to_equity}%).")
            elif debt_to_equity < 80.0:
                debt_points.append(f"Moderate debt levels relative to equity ({debt_to_equity}%).")
            else:
                debt_points.append(f"Elevated debt obligations relative to equity ({debt_to_equity}%).")

        if current_ratio is not None:
            if current_ratio >= 1.5:
                debt_points.append(f"Strong short-term liquidity with a current ratio of {current_ratio}x.")
            elif current_ratio >= 1.0:
                debt_points.append(f"Adequate liquidity buffer (Current Ratio: {current_ratio}x).")
            else:
                debt_points.append(f"Tight working capital liquidity (Current Ratio: {current_ratio}x).")

        debt_stability_assessment = " ".join(debt_points) or "Solvency metrics partially unavailable."

        # 5. Composite Scoring
        score = 50.0
        if operating_margin is not None:
            score += 15.0 if operating_margin > 18.0 else (8.0 if operating_margin > 10.0 else -10.0)
        if roe is not None:
            score += 15.0 if roe > 18.0 else (8.0 if roe > 10.0 else -5.0)
        if debt_to_equity is not None:
            score += 10.0 if debt_to_equity < 40.0 else (-10.0 if debt_to_equity > 100.0 else 0)
        if current_ratio is not None:
            score += 10.0 if current_ratio >= 1.4 else (-5.0 if current_ratio < 1.0 else 2.0)
        score = max(5.0, min(95.0, round(score, 1)))

        if score >= 80:
            rating = "Strong"
        elif score >= 65:
            rating = "Healthy"
        elif score >= 50:
            rating = "Moderate"
        elif score >= 35:
            rating = "Caution"
        else:
            rating = "Weak"

        # 6. Concise Narrative Summary
        summary = (
            f"{company_name} ({clean_ticker}) displays a {rating.lower()} fundamental profile with a fundamental "
            f"health score of {score}/100. "
            f"{profitability_assessment} {debt_stability_assessment}"
        )

        return FundamentalAnalysisOutput(
            ticker=clean_ticker,
            company_name=company_name,
            currency=currency,
            financial_currency=fin_currency or currency,
            market_cap=market_cap,
            ratios=ratios,
            profitability_assessment=profitability_assessment,
            debt_stability_assessment=debt_stability_assessment,
            historical_comparison=comparison,
            missing_data_fields=missing_fields,
            summary_explanation=summary,
            overall_fundamental_score=score,
            rating=rating,
        )
