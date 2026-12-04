"""
Test Suite for Module 6: Risk Analysis Agent
Validates:
1. Daily return standard deviation & annualized volatility (std * sqrt(252))
2. Maximum Drawdown formula ((Lowest - Previous Peak) / Previous Peak) * 100
3. Financial & sector-related risk identification (including unconfirmed data handling)
4. Cross-agent conflict detection across Fundamental, Technical, and News agents
5. Missing or outdated information audit
6. Alternative hypothetical scenarios & uncertainty/limitation explanations
7. Real stock end-to-end execution & FastAPI /api/agents/risk endpoint
"""

import unittest
from datetime import datetime, timedelta, timezone
import numpy as np
import pandas as pd
from fastapi.testclient import TestClient

from agents.risk_agent import RiskAnalysisAgent
from agents.schemas import (
    RiskAnalysisOutput,
    FundamentalAnalysisOutput,
    FinancialRatios,
    HistoricalPerformanceComparison,
    TechnicalAnalysisOutput,
    TechnicalIndicatorsSummary,
    NewsSentimentOutput,
    NewsArticleItem,
)
from main import app


class TestRiskAnalysisAgent(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.agent = RiskAnalysisAgent()
        cls.client = TestClient(app)

    def test_volatility_and_max_drawdown_exact_math(self):
        dates = pd.date_range("2026-06-01", periods=6, freq="D")
        # Peak = 1000.0 on 2026-06-02, Trough = 800.0 on 2026-06-04 -> MDD = -20.0%
        closes = pd.Series([900.0, 1000.0, 920.0, 800.0, 850.0, 950.0], index=dates)

        vol_m, dd_m, var_95 = self.agent._compute_volatility_and_drawdown(
            closes, "Test Corp", "6mo", "INR"
        )

        expected_returns = closes.pct_change().dropna()
        expected_daily_std = round(float(expected_returns.std() * 100.0), 3)
        expected_ann_vol = round(float(expected_returns.std() * np.sqrt(252) * 100.0), 2)

        self.assertEqual(vol_m.daily_volatility_pct, expected_daily_std)
        self.assertEqual(vol_m.annualized_volatility_pct, expected_ann_vol)
        self.assertEqual(vol_m.trading_days_analyzed, 6)
        self.assertEqual(dd_m.maximum_drawdown_pct, -20.0)
        self.assertEqual(dd_m.peak_price, 1000.0)
        self.assertEqual(dd_m.peak_date, "2026-06-02")
        self.assertEqual(dd_m.trough_price, 800.0)
        self.assertEqual(dd_m.trough_date, "2026-06-04")
        self.assertIsNotNone(var_95)
        self.assertIn("-20.0%", dd_m.interpretation)

    def test_cross_agent_conflict_detection(self):
        fund = FundamentalAnalysisOutput(
            ticker="TEST",
            company_name="Test Corp",
            currency="INR",
            ratios=FinancialRatios(debt_to_equity=125.0, current_ratio=0.9, operating_margin=5.0, pe_ratio=60.0),
            profitability_assessment="Weak margins",
            debt_stability_assessment="High debt",
            historical_comparison=HistoricalPerformanceComparison(
                period_labels=["2024-03-31"],
                revenue_growth_yoy=-8.5,
                earnings_growth_yoy=-14.2,
            ),
            missing_data_fields=["forwardPE"],
            summary_explanation="Weak fundamentals",
            overall_fundamental_score=32.0,
            rating="Weak",
        )
        tech = TechnicalAnalysisOutput(
            ticker="TEST",
            currency="INR",
            period="6mo",
            indicators_summary=TechnicalIndicatorsSummary(
                current_price=120.0,
                rsi_condition="Neutral",
                macd_condition="Bullish Crossover",
                historical_volatility_pct=28.0,
                primary_trend="Bullish (Upward)",
            ),
            chart_series=[],
            predefined_conditions=["Price above SMA-20"],
            signal_summary="Uptrend",
            overall_technical_score=78.0,
        )
        old_date = (datetime.now(timezone.utc) - timedelta(days=45)).isoformat()
        news = NewsSentimentOutput(
            ticker="TEST",
            company_name="Test Corp",
            total_articles_analyzed=2,
            sentiment_breakdown={"Positive": 0, "Negative": 2, "Neutral": 0},
            average_sentiment_score=-0.75,
            overall_sentiment_label="Bearish",
            articles=[
                NewsArticleItem(
                    id="n1",
                    title="Rumors suggest regulatory scrutiny",
                    publisher="Wire",
                    source_url="",
                    published_date=old_date,
                    summary="Negative development",
                    sentiment="Negative",
                    sentiment_score=-0.75,
                    verification_status="Unconfirmed Rumor",
                )
            ],
            conflicting_reports_flag=False,
            summary_explanation="Bearish news",
        )

        divergence = self.agent._detect_cross_agent_conflicts(fund, tech, news)
        self.assertTrue(divergence.has_conflict)
        self.assertEqual(divergence.severity, "High")
        self.assertGreaterEqual(len(divergence.conflicts_list), 2)

        # Verify financial risks & missing/outdated audit
        fin_risks, unconfirmed = self.agent._analyze_financial_risks(fund, None, None, None)
        self.assertTrue(any("leverage" in r.lower() for r in fin_risks))
        self.assertTrue(any("liquidity" in r.lower() for r in fin_risks))
        self.assertTrue(any("revenue" in r.lower() for r in fin_risks))
        self.assertTrue(any("earnings" in r.lower() for r in fin_risks))

        audit = self.agent._audit_missing_or_outdated_info("6mo", 25, fund, news, unconfirmed)
        self.assertTrue(any("incomplete historical" in i.lower() for i in audit))
        self.assertTrue(any("forwardpe" in i.lower() for i in audit))
        self.assertTrue(any("outdated" in i.lower() for i in audit))
        self.assertTrue(any("unconfirmed" in i.lower() for i in audit))
        self.assertTrue(any("source urls" in i.lower() for i in audit))

    def test_real_stock_end_to_end_and_api_endpoint(self):
        # Real stock test via FastAPI /api/agents/risk
        resp = self.client.get("/api/agents/risk", params={"ticker": "INFY", "market": "NSE", "period": "6mo"})
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        parsed = RiskAnalysisOutput(**data)

        self.assertEqual(parsed.ticker, "INFY")
        self.assertGreater(parsed.historical_volatility_pct, 0.0)
        self.assertLessEqual(parsed.maximum_drawdown_pct, 0.0)
        self.assertIsNotNone(parsed.volatility_details)
        self.assertIsNotNone(parsed.drawdown_details)
        self.assertGreater(len(parsed.financial_risks), 0)
        self.assertGreater(len(parsed.sector_risks), 0)
        self.assertGreater(len(parsed.known_facts), 0)
        self.assertGreater(len(parsed.data_limitations), 0)
        self.assertIn("Hypothetical", parsed.scenarios.bull_case)
        self.assertIn("Hypothetical", parsed.scenarios.base_case)
        self.assertIn("Hypothetical", parsed.scenarios.bear_case)
        self.assertIn(parsed.overall_risk_level, ["Low", "Moderate", "Elevated", "High"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
