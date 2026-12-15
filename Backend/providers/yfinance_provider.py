"""
Yahoo Finance Data Provider Implementation (Module 2 Financial Data Provider)
Uses yfinance library with comprehensive error handling, caching, and structure formatting.
"""
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
import yfinance as yf
import pandas as pd
from .base_provider import BaseFinancialDataProvider

# Comprehensive stock universe lookup for fast, reliable autocomplete & resolution
COMMON_STOCKS: List[Dict[str, str]] = [
    # NSE (India - Nifty 50 & Major Large Caps)
    {"name": "Infosys Limited", "ticker": "INFY.NS", "exchange": "NSE", "currency": "INR", "keywords": "infosys infy it software"},
    {"name": "Reliance Industries Ltd", "ticker": "RELIANCE.NS", "exchange": "NSE", "currency": "INR", "keywords": "reliance rspl ril energy telecom"},
    {"name": "Tata Consultancy Services", "ticker": "TCS.NS", "exchange": "NSE", "currency": "INR", "keywords": "tcs tata consultancy it"},
    {"name": "HDFC Bank Limited", "ticker": "HDFCBANK.NS", "exchange": "NSE", "currency": "INR", "keywords": "hdfc hdfcbank bank"},
    {"name": "ICICI Bank Limited", "ticker": "ICICIBANK.NS", "exchange": "NSE", "currency": "INR", "keywords": "icici icicibank bank"},
    {"name": "State Bank of India", "ticker": "SBIN.NS", "exchange": "NSE", "currency": "INR", "keywords": "sbi sbin state bank"},
    {"name": "Bharti Airtel Limited", "ticker": "BHARTIARTL.NS", "exchange": "NSE", "currency": "INR", "keywords": "airtel bharti telecom"},
    {"name": "ITC Limited", "ticker": "ITC.NS", "exchange": "NSE", "currency": "INR", "keywords": "itc fmcg"},
    {"name": "Wipro Limited", "ticker": "WIPRO.NS", "exchange": "NSE", "currency": "INR", "keywords": "wipro it"},
    {"name": "Larsen & Toubro Ltd", "ticker": "LT.NS", "exchange": "NSE", "currency": "INR", "keywords": "l&t lt larsen infra"},
    {"name": "Tata Motors Limited", "ticker": "TATAMOTORS.NS", "exchange": "NSE", "currency": "INR", "keywords": "tata motors tatamotors auto"},
    {"name": "Hindustan Unilever Ltd", "ticker": "HINDUNILVR.NS", "exchange": "NSE", "currency": "INR", "keywords": "hul hindunilvr unilever fmcg"},
    {"name": "Kotak Mahindra Bank Ltd", "ticker": "KOTAKBANK.NS", "exchange": "NSE", "currency": "INR", "keywords": "kotak kotakbank bank"},
    {"name": "Axis Bank Limited", "ticker": "AXISBANK.NS", "exchange": "NSE", "currency": "INR", "keywords": "axis axisbank bank"},
    {"name": "Bajaj Finance Limited", "ticker": "BAJFINANCE.NS", "exchange": "NSE", "currency": "INR", "keywords": "bajaj bajfinance nbfc"},
    {"name": "Maruti Suzuki India Ltd", "ticker": "MARUTI.NS", "exchange": "NSE", "currency": "INR", "keywords": "maruti suzuki auto"},
    {"name": "Asian Paints Limited", "ticker": "ASIANPAINT.NS", "exchange": "NSE", "currency": "INR", "keywords": "asian paints"},
    {"name": "Sun Pharmaceutical Inds", "ticker": "SUNPHARMA.NS", "exchange": "NSE", "currency": "INR", "keywords": "sun pharma sunpharma"},
    {"name": "Titan Company Limited", "ticker": "TITAN.NS", "exchange": "NSE", "currency": "INR", "keywords": "titan tata jewellery"},
    {"name": "HCL Technologies Ltd", "ticker": "HCLTECH.NS", "exchange": "NSE", "currency": "INR", "keywords": "hcl hcltech it"},
    {"name": "Tech Mahindra Limited", "ticker": "TECHM.NS", "exchange": "NSE", "currency": "INR", "keywords": "tech mahindra techm it"},
    {"name": "UltraTech Cement Ltd", "ticker": "ULTRACEMCO.NS", "exchange": "NSE", "currency": "INR", "keywords": "ultratech cement"},
    {"name": "NTPC Limited", "ticker": "NTPC.NS", "exchange": "NSE", "currency": "INR", "keywords": "ntpc power energy"},
    {"name": "Power Grid Corp of India", "ticker": "POWERGRID.NS", "exchange": "NSE", "currency": "INR", "keywords": "powergrid power"},
    {"name": "Oil & Natural Gas Corp", "ticker": "ONGC.NS", "exchange": "NSE", "currency": "INR", "keywords": "ongc oil gas"},
    {"name": "Coal India Limited", "ticker": "COALINDIA.NS", "exchange": "NSE", "currency": "INR", "keywords": "coal india coalindia"},
    {"name": "Adani Enterprises Ltd", "ticker": "ADANIENT.NS", "exchange": "NSE", "currency": "INR", "keywords": "adani adanient"},
    {"name": "Adani Ports & SEZ Ltd", "ticker": "ADANIPORTS.NS", "exchange": "NSE", "currency": "INR", "keywords": "adani ports adaniports"},
    {"name": "Tata Steel Limited", "ticker": "TATASTEEL.NS", "exchange": "NSE", "currency": "INR", "keywords": "tata steel tatasteel"},
    {"name": "JSW Steel Limited", "ticker": "JSWSTEEL.NS", "exchange": "NSE", "currency": "INR", "keywords": "jsw steel jswsteel"},
    {"name": "Mahindra & Mahindra Ltd", "ticker": "M&M.NS", "exchange": "NSE", "currency": "INR", "keywords": "mahindra m&m auto"},
    {"name": "Bajaj Auto Limited", "ticker": "BAJAJ-AUTO.NS", "exchange": "NSE", "currency": "INR", "keywords": "bajaj auto"},
    {"name": "Dr. Reddy's Laboratories", "ticker": "DRREDDY.NS", "exchange": "NSE", "currency": "INR", "keywords": "dr reddy drreddy pharma"},
    {"name": "Cipla Limited", "ticker": "CIPLA.NS", "exchange": "NSE", "currency": "INR", "keywords": "cipla pharma"},
    {"name": "Nestle India Limited", "ticker": "NESTLEIND.NS", "exchange": "NSE", "currency": "INR", "keywords": "nestle fmcg"},

    # BSE (India)
    {"name": "Infosys (BSE)", "ticker": "INFY.BO", "exchange": "BSE", "currency": "INR", "keywords": "infosys infy bse"},
    {"name": "Reliance Industries (BSE)", "ticker": "RELIANCE.BO", "exchange": "BSE", "currency": "INR", "keywords": "reliance rspl bse"},
    {"name": "TCS (BSE)", "ticker": "TCS.BO", "exchange": "BSE", "currency": "INR", "keywords": "tcs bse"},
    {"name": "HDFC Bank (BSE)", "ticker": "HDFCBANK.BO", "exchange": "BSE", "currency": "INR", "keywords": "hdfc hdfcbank bse"},
    {"name": "ICICI Bank (BSE)", "ticker": "ICICIBANK.BO", "exchange": "BSE", "currency": "INR", "keywords": "icici icicibank bse"},
    {"name": "State Bank of India (BSE)", "ticker": "SBIN.BO", "exchange": "BSE", "currency": "INR", "keywords": "sbi sbin bse"},
    {"name": "ITC Limited (BSE)", "ticker": "ITC.BO", "exchange": "BSE", "currency": "INR", "keywords": "itc bse"},
    {"name": "Wipro Limited (BSE)", "ticker": "WIPRO.BO", "exchange": "BSE", "currency": "INR", "keywords": "wipro bse"},
    {"name": "Bharti Airtel (BSE)", "ticker": "BHARTIARTL.BO", "exchange": "BSE", "currency": "INR", "keywords": "airtel bharti bse"},
    {"name": "Larsen & Toubro (BSE)", "ticker": "LT.BO", "exchange": "BSE", "currency": "INR", "keywords": "l&t lt bse"},
    {"name": "Tata Motors (BSE)", "ticker": "TATAMOTORS.BO", "exchange": "BSE", "currency": "INR", "keywords": "tata motors bse"},
    {"name": "Hindustan Unilever (BSE)", "ticker": "HINDUNILVR.BO", "exchange": "BSE", "currency": "INR", "keywords": "hul hindunilvr bse"},

    # US (NASDAQ)
    {"name": "Apple Inc.", "ticker": "AAPL", "exchange": "NASDAQ", "currency": "USD", "keywords": "apple aapl tech"},
    {"name": "Microsoft Corporation", "ticker": "MSFT", "exchange": "NASDAQ", "currency": "USD", "keywords": "microsoft msft tech"},
    {"name": "NVIDIA Corporation", "ticker": "NVDA", "exchange": "NASDAQ", "currency": "USD", "keywords": "nvidia nvda ai semiconductor"},
    {"name": "Alphabet Inc. (Google)", "ticker": "GOOGL", "exchange": "NASDAQ", "currency": "USD", "keywords": "google alphabet googl"},
    {"name": "Amazon.com, Inc.", "ticker": "AMZN", "exchange": "NASDAQ", "currency": "USD", "keywords": "amazon amzn cloud retail"},
    {"name": "Tesla, Inc.", "ticker": "TSLA", "exchange": "NASDAQ", "currency": "USD", "keywords": "tesla tsla ev auto"},
    {"name": "Meta Platforms, Inc.", "ticker": "META", "exchange": "NASDAQ", "currency": "USD", "keywords": "meta facebook social"},
    {"name": "Netflix, Inc.", "ticker": "NFLX", "exchange": "NASDAQ", "currency": "USD", "keywords": "netflix nflx streaming"},
    {"name": "Advanced Micro Devices", "ticker": "AMD", "exchange": "NASDAQ", "currency": "USD", "keywords": "amd semiconductor"},
    {"name": "Broadcom Inc.", "ticker": "AVGO", "exchange": "NASDAQ", "currency": "USD", "keywords": "broadcom avgo semiconductor"},
    {"name": "Intel Corporation", "ticker": "INTC", "exchange": "NASDAQ", "currency": "USD", "keywords": "intel intc semiconductor"},
    {"name": "Adobe Inc.", "ticker": "ADBE", "exchange": "NASDAQ", "currency": "USD", "keywords": "adobe adbe software"},
    {"name": "Costco Wholesale Corp", "ticker": "COST", "exchange": "NASDAQ", "currency": "USD", "keywords": "costco cost retail"},
    {"name": "PepsiCo, Inc.", "ticker": "PEP", "exchange": "NASDAQ", "currency": "USD", "keywords": "pepsi pepsico pep"},
    {"name": "Qualcomm Incorporated", "ticker": "QCOM", "exchange": "NASDAQ", "currency": "USD", "keywords": "qualcomm qcom semiconductor"},

    # US (NYSE)
    {"name": "JPMorgan Chase & Co.", "ticker": "JPM", "exchange": "NYSE", "currency": "USD", "keywords": "jpmorgan chase jpm bank"},
    {"name": "Berkshire Hathaway Inc.", "ticker": "BRK-B", "exchange": "NYSE", "currency": "USD", "keywords": "berkshire brk buffett"},
    {"name": "Visa Inc.", "ticker": "V", "exchange": "NYSE", "currency": "USD", "keywords": "visa payments"},
    {"name": "Mastercard Incorporated", "ticker": "MA", "exchange": "NYSE", "currency": "USD", "keywords": "mastercard ma payments"},
    {"name": "Walmart Inc.", "ticker": "WMT", "exchange": "NYSE", "currency": "USD", "keywords": "walmart wmt retail"},
    {"name": "Johnson & Johnson", "ticker": "JNJ", "exchange": "NYSE", "currency": "USD", "keywords": "johnson jnj pharma"},
    {"name": "UnitedHealth Group Inc.", "ticker": "UNH", "exchange": "NYSE", "currency": "USD", "keywords": "unitedhealth unh healthcare"},
    {"name": "The Walt Disney Company", "ticker": "DIS", "exchange": "NYSE", "currency": "USD", "keywords": "disney dis media"},
    {"name": "The Coca-Cola Company", "ticker": "KO", "exchange": "NYSE", "currency": "USD", "keywords": "coca cola ko"},
    {"name": "Procter & Gamble Co.", "ticker": "PG", "exchange": "NYSE", "currency": "USD", "keywords": "procter gamble pg"},
    {"name": "Exxon Mobil Corporation", "ticker": "XOM", "exchange": "NYSE", "currency": "USD", "keywords": "exxon xom energy"},
    {"name": "Salesforce, Inc.", "ticker": "CRM", "exchange": "NYSE", "currency": "USD", "keywords": "salesforce crm cloud"},
    {"name": "Oracle Corporation", "ticker": "ORCL", "exchange": "NYSE", "currency": "USD", "keywords": "oracle orcl database"},
    {"name": "Bank of America Corp", "ticker": "BAC", "exchange": "NYSE", "currency": "USD", "keywords": "bank of america bac"},
]

# Fallback aliases for tickers that underwent corporate demergers/renames on Yahoo Finance
TICKER_FALLBACKS: Dict[str, List[str]] = {
    "TATAMOTORS.NS": ["TATAMOTORS.NS", "TMPV.NS", "TATAMOTORS.BO"],
    "ZOMATO.NS": ["ZOMATO.NS", "ETERNAL.NS"],
}

class YahooFinanceProvider(BaseFinancialDataProvider):
    """Concrete provider communicating with Yahoo Finance via yfinance."""

    @property
    def provider_name(self) -> str:
        return "Yahoo Finance API (yfinance)"

    def resolve_symbol(self, query: str, market: str = "NSE") -> str:
        """Resolves free-form company name or ticker into provider-compatible ticker."""
        clean = query.strip().upper()

        # If already formatted with an exchange suffix
        if clean.endswith(".NS") or clean.endswith(".BO"):
            return clean

        # Check in common registry
        q_lower = query.strip().lower()
        for item in COMMON_STOCKS:
            if q_lower in item["keywords"] or q_lower == item["name"].lower() or clean == item["ticker"].split(".")[0]:
                if market.upper() == "BSE" and item["exchange"] == "BSE":
                    return item["ticker"]
                if market.upper() == "NSE" and item["exchange"] == "NSE":
                    return item["ticker"]
                if market.upper() in ["NYSE", "NASDAQ"] and item["exchange"] in ["NYSE", "NASDAQ"]:
                    return item["ticker"]
                return item["ticker"]

        # Market-specific defaulting
        if market.upper() == "NSE":
            return f"{clean}.NS"
        elif market.upper() == "BSE":
            return f"{clean}.BO"
        return clean

    def search_symbols(self, query: str, market: str = "NSE") -> List[Dict[str, Any]]:
        """Provides instant autocomplete suggestions for company names or tickers."""
        q_clean = query.strip().lower()
        m_upper = market.upper()
        if not q_clean:
            # Return all initialized companies for the chosen market
            return [
                {
                    "ticker": s["ticker"],
                    "name": s["name"],
                    "exchange": s["exchange"],
                    "currency": s["currency"],
                }
                for s in COMMON_STOCKS
                if s["exchange"] == m_upper
            ]

        matches = []
        for stock in COMMON_STOCKS:
            if (
                q_clean in stock["name"].lower()
                or q_clean in stock["ticker"].lower()
                or q_clean in stock["keywords"]
            ):
                matches.append({
                    "ticker": stock["ticker"],
                    "name": stock["name"],
                    "exchange": stock["exchange"],
                    "currency": stock["currency"],
                })

        # Prioritize matches in the currently selected market
        matches.sort(key=lambda item: 0 if item["exchange"] == m_upper else 1)

        # If no local registry matches, create a structured candidate
        if not matches:
            resolved = self.resolve_symbol(query, market)
            matches.append({
                "ticker": resolved,
                "name": query.strip().upper(),
                "exchange": m_upper,
                "currency": "INR" if m_upper in ["NSE", "BSE"] else "USD",
            })

        return matches[:12]

    def get_profile(self, ticker: str) -> Dict[str, Any]:
        """Retrieves verified company profile, capitalization, sector, and industry."""
        stock = yf.Ticker(ticker)
        try:
            info = stock.info or {}
        except Exception:
            info = {}

        fast_market_cap = None
        fast_currency = None
        try:
            fi = stock.fast_info
            if fi:
                fast_market_cap = fi.get("marketCap")
                fast_currency = fi.get("currency")
        except Exception:
            pass

        matched_stock = next((s for s in COMMON_STOCKS if s["ticker"].upper() == ticker.upper()), None)
        company_name = (
            info.get("longName")
            or info.get("shortName")
            or (matched_stock["name"] if matched_stock else None)
            or ticker.split(".")[0]
        )
        exchange = (
            info.get("exchange")
            or (matched_stock["exchange"] if matched_stock else None)
            or ("NSE" if ticker.endswith(".NS") else "BSE" if ticker.endswith(".BO") else "NASDAQ")
        )
        currency = (
            info.get("currency")
            or fast_currency
            or (matched_stock["currency"] if matched_stock else None)
            or ("INR" if ticker.endswith((".NS", ".BO")) else "USD")
        )

        return {
            "company_name": company_name,
            "ticker": ticker,
            "exchange": exchange,
            "currency": currency,
            "sector": info.get("sector", "Not Available"),
            "industry": info.get("industry", "Not Available"),
            "market_cap": info.get("marketCap") or fast_market_cap,
            "website": info.get("website", "Not Available"),
            "description": info.get("longBusinessSummary") or info.get("description") or "Company business profile description not available.",
            "data_source": self.provider_name,
            "retrieved_at": datetime.now(timezone.utc).isoformat(),
        }

    def get_historical_ohlcv(self, ticker: str, period: str = "6mo") -> pd.DataFrame:
        """Retrieves raw OHLCV historical dataframe for the specified period with resilient fallbacks."""
        valid_periods = ["1mo", "3mo", "6mo", "1y", "5y", "max"]
        p = period if period in valid_periods else "6mo"

        upper_ticker = ticker.upper()
        candidates = list(TICKER_FALLBACKS.get(upper_ticker, [upper_ticker]))
        # Yahoo Finance often returns only 1 row for .BO (BSE) tickers; add .NS as fallback
        if upper_ticker.endswith(".BO"):
            ns_alt = upper_ticker[:-3] + ".NS"
            if ns_alt not in candidates:
                candidates.append(ns_alt)

        best_df = pd.DataFrame()
        for cand in candidates:
            for fetcher in (
                lambda c: yf.Ticker(c).history(period=p),
                lambda c: yf.download(c, period=p, progress=False, auto_adjust=False),
            ):
                try:
                    df = fetcher(cand)
                    if df is not None and not df.empty:
                        if isinstance(df.columns, pd.MultiIndex):
                            df.columns = df.columns.get_level_values(0)
                        if len(df) >= 10:
                            return df
                        if len(df) > len(best_df):
                            best_df = df
                except Exception:
                    pass

        return best_df

    def get_financial_statements(self, ticker: str, frequency: str = "annual") -> Dict[str, Any]:
        """
        Retrieves Income Statement, Balance Sheet, and Cash Flow statement.
        Supports both annual and quarterly frequencies.
        Missing data displays 'Not Available'.
        """
        stock = yf.Ticker(ticker)
        is_quarterly = frequency.lower() == "quarterly"

        try:
            if is_quarterly:
                inc_df = stock.quarterly_financials
                bal_df = stock.quarterly_balance_sheet
                cf_df = stock.quarterly_cashflow
            else:
                inc_df = stock.financials
                bal_df = stock.balance_sheet
                cf_df = stock.cashflow
        except Exception:
            inc_df, bal_df, cf_df = None, None, None

        return {
            "frequency": "quarterly" if is_quarterly else "annual",
            "income_statement": self._format_statement(inc_df),
            "balance_sheet": self._format_statement(bal_df),
            "cash_flow": self._format_statement(cf_df),
        }

    def _format_statement(self, df: Optional[pd.DataFrame]) -> Dict[str, Any]:
        """Formats DataFrame metrics into structured, JSON-serializable dictionaries."""
        if df is None or df.empty:
            return {"available": False, "statement": {}, "dates": [], "metrics": []}

        clean_df = df.fillna("Not Available")
        # Format date columns to standard YYYY-MM-DD
        date_cols = [str(col)[:10] for col in clean_df.columns]
        clean_df.columns = date_cols

        statement_dict = clean_df.to_dict()
        metrics = list(clean_df.index)

        return {
            "available": True,
            "dates": date_cols,
            "metrics": metrics,
            "statement": statement_dict,
        }
