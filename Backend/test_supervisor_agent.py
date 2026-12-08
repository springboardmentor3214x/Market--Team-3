"""
Test Suite for Module 7: Supervisor Agent and Multi-Agent Orchestration (LangGraph)

Validates:
1. Full 4-agent LangGraph orchestration & shared state transitions
2. Bounded retries when an agent fails transiently and succeeds on retry
3. Repeated failure handling without fabricating missing data or news
4. Invalid / malformed output rejection and schema validation
5. Cross-agent conflict detection and warning preservation
6. Natural-language query resolution & selective agent planning
7. Invalid request handling
8. Live end-to-end multi-company verification (INFY on NSE & AAPL on NASDAQ) + FastAPI endpoint
"""

import unittest
from unittest.mock import MagicMock
from fastapi.testclient import TestClient

from agents.supervisor_agent import SupervisorAgent
from agents.schemas import (
    FundamentalAnalysisOutput,
    FinancialRatios,
    HistoricalPerformanceComparison,
    TechnicalAnalysisOutput,
    TechnicalIndicatorsSummary,
    TechnicalIndicatorPoint,
    NewsSentimentOutput,
    NewsArticleItem,
    RiskAnalysisOutput,
    CrossAgentDivergence,
    ScenarioAnalysis,
    VolatilityMetrics,
    DrawdownMetrics,
    SupervisorResearchPackage,
)
from main import app


def _make_fundamental(ticker="INFY.NS", name="Infosys Limited", score=78.0, rating="Strong"):
    return FundamentalAnalysisOutput(
        ticker=ticker,
        company_name=name,
        currency="INR" if ticker.endswith(".NS") else "USD",
        ratios=FinancialRatios(pe_ratio=24.5, roe=28.0, debt_to_equity=12.0, net_margin=16.5),
        profitability_assessment="Strong profitability",
        debt_stability_assessment="Low debt",
        historical_comparison=HistoricalPerformanceComparison(
            period_labels=["2024", "2025"],
            revenue_trend=[1000.0, 1120.0],
            net_income_trend=[160.0, 185.0],
            revenue_growth_yoy=12.0,
            earnings_growth_yoy=15.6,
        ),
        missing_data_fields=[],
        summary_explanation="Solid fundamentals with consistent growth.",
        overall_fundamental_score=score,
        rating=rating,
    )


def _make_technical(ticker="INFY.NS", trend="Bullish (Upward)", score=72.0):
    return TechnicalAnalysisOutput(
        ticker=ticker,
        currency="INR" if ticker.endswith(".NS") else "USD",
        period="6mo",
        indicators_summary=TechnicalIndicatorsSummary(
            current_price=1650.0,
            sma_20=1610.0,
            sma_50=1580.0,
            rsi_14=58.0,
            rsi_condition="Neutral",
            macd_condition="Bullish Crossover",
            historical_volatility_pct=21.5,
            primary_trend=trend,
        ),
        chart_series=[TechnicalIndicatorPoint(date="2026-12-01", close=1650.0)],
        predefined_conditions=["Price above SMA-20"],
        signal_summary="Uptrend supported by moving averages.",
        overall_technical_score=score,
    )


def _make_news(ticker="INFY.NS", name="Infosys Limited", avg_score=0.45, label="Bullish", articles=2):
    items = [
        NewsArticleItem(
            id=f"art-{i}",
            title=f"{name} announces quarterly results {i}",
            publisher="Reuters",
            source_url="https://example.com/news",
            published_date="2026-12-05T10:00:00Z",
            summary="Quarterly update",
            sentiment="Positive" if avg_score >= 0 else "Negative",
            sentiment_score=avg_score,
        )
        for i in range(articles)
    ]
    return NewsSentimentOutput(
        ticker=ticker,
        company_name=name,
        total_articles_analyzed=articles,
        sentiment_breakdown={"positive": articles if avg_score >= 0 else 0, "negative": 0 if avg_score >= 0 else articles, "neutral": 0},
        average_sentiment_score=avg_score,
        overall_sentiment_label=label,
        articles=items,
        summary_explanation="Recent news sentiment summary." if articles > 0 else "No recent news articles retrieved.",
    )


def _make_risk(ticker="INFY.NS", name="Infosys Limited", risk_level="Moderate", risk_score=42.0):
    return RiskAnalysisOutput(
        ticker=ticker,
        company_name=name,
        currency="INR" if ticker.endswith(".NS") else "USD",
        historical_volatility_pct=21.5,
        daily_volatility_pct=1.35,
        volatility_details=VolatilityMetrics(
            daily_volatility_pct=1.35,
            annualized_volatility_pct=21.5,
            volatility_level="Moderate",
            interpretation="Moderate annualized volatility.",
            trading_days_analyzed=120,
        ),
        maximum_drawdown_pct=-11.2,
        drawdown_details=DrawdownMetrics(
            maximum_drawdown_pct=-11.2,
            peak_price=1750.0,
            peak_date="2026-09-01",
            trough_price=1554.0,
            trough_date="2026-10-15",
            interpretation="Peak-to-trough drawdown of -11.2%.",
        ),
        cross_agent_divergence=CrossAgentDivergence(has_conflict=False),
        scenarios=ScenarioAnalysis(
            bull_case="Continued margin expansion.",
            base_case="Steady revenue growth.",
            bear_case="Macro slowdown impacts IT budgets.",
        ),
        overall_risk_level=risk_level,
        risk_score=risk_score,
        summary_explanation="Moderate overall risk profile.",
    )


class TestSupervisorAgentUnit(unittest.TestCase):
    def test_full_orchestration_success(self):
        fund_mock = MagicMock()
        tech_mock = MagicMock()
        news_mock = MagicMock()
        risk_mock = MagicMock()

        fund_mock.analyze.return_value = _make_fundamental()
        tech_mock.analyze.return_value = _make_technical()
        news_mock.analyze.return_value = _make_news()
        risk_mock.analyze.return_value = _make_risk()

        supervisor = SupervisorAgent(
            fundamental_agent=fund_mock,
            technical_agent=tech_mock,
            news_agent=news_mock,
            risk_agent=risk_mock,
        )
        pkg = supervisor.run(ticker="INFY", exchange="NSE", period="6mo")

        self.assertIsInstance(pkg, SupervisorResearchPackage)
        self.assertEqual(pkg.ticker, "INFY.NS")
        self.assertEqual(pkg.workflow_status, "completed")
        self.assertTrue(pkg.ready_for_report)
        self.assertIsNotNone(pkg.fundamental)
        self.assertIsNotNone(pkg.technical)
        self.assertIsNotNone(pkg.news)
        self.assertIsNotNone(pkg.risk)
        for name in ("fundamental", "technical", "news", "risk"):
            self.assertEqual(pkg.agent_execution[name].status, "completed")
            self.assertTrue(pkg.agent_execution[name].is_valid)
            self.assertEqual(pkg.agent_execution[name].attempts, 1)

    def test_bounded_retry_recovers_transient_failure(self):
        fund_mock = MagicMock()
        tech_mock = MagicMock()
        news_mock = MagicMock()
        risk_mock = MagicMock()

        fund_mock.analyze.return_value = _make_fundamental()
        tech_mock.analyze.side_effect = [RuntimeError("Transient timeout"), _make_technical()]
        news_mock.analyze.return_value = _make_news()
        risk_mock.analyze.return_value = _make_risk()

        supervisor = SupervisorAgent(
            fundamental_agent=fund_mock,
            technical_agent=tech_mock,
            news_agent=news_mock,
            risk_agent=risk_mock,
            default_max_retries=2,
        )
        pkg = supervisor.run(ticker="INFY", exchange="NSE")

        self.assertEqual(pkg.workflow_status, "completed")
        self.assertEqual(pkg.agent_execution["technical"].attempts, 2)
        self.assertEqual(pkg.agent_execution["technical"].status, "completed")
        self.assertIsNotNone(pkg.technical)

    def test_repeated_news_failure_does_not_fabricate_news(self):
        fund_mock = MagicMock()
        tech_mock = MagicMock()
        news_mock = MagicMock()
        risk_mock = MagicMock()

        fund_mock.analyze.return_value = _make_fundamental()
        tech_mock.analyze.return_value = _make_technical()
        news_mock.analyze.side_effect = ConnectionError("RSS feed unreachable")
        risk_mock.analyze.return_value = _make_risk()

        supervisor = SupervisorAgent(
            fundamental_agent=fund_mock,
            technical_agent=tech_mock,
            news_agent=news_mock,
            risk_agent=risk_mock,
            default_max_retries=1,
        )
        pkg = supervisor.run(ticker="INFY", exchange="NSE")

        self.assertEqual(pkg.workflow_status, "partial_success")
        self.assertTrue(pkg.ready_for_report)
        self.assertIsNone(pkg.news)
        self.assertEqual(pkg.agent_execution["news"].status, "failed")
        self.assertEqual(pkg.agent_execution["news"].attempts, 2)  # 1 initial + 1 retry
        self.assertTrue(any("News" in l for l in pkg.limitations))
        self.assertTrue(any("News" in w for w in pkg.warnings))
        # Risk agent must receive news_output=None (never fabricated)
        _, kwargs = risk_mock.analyze.call_args
        self.assertIsNone(kwargs["news_output"])

    def test_invalid_output_rejected_and_handled(self):
        fund_mock = MagicMock()
        tech_mock = MagicMock()
        news_mock = MagicMock()
        risk_mock = MagicMock()

        fund_mock.analyze.return_value = {"bad": "payload"}  # Invalid schema
        tech_mock.analyze.return_value = _make_technical()
        news_mock.analyze.return_value = _make_news()
        risk_mock.analyze.return_value = _make_risk()

        supervisor = SupervisorAgent(
            fundamental_agent=fund_mock,
            technical_agent=tech_mock,
            news_agent=news_mock,
            risk_agent=risk_mock,
            default_max_retries=1,
        )
        pkg = supervisor.run(ticker="INFY", exchange="NSE")

        self.assertEqual(pkg.workflow_status, "partial_success")
        self.assertIsNone(pkg.fundamental)
        self.assertEqual(pkg.agent_execution["fundamental"].status, "failed")
        self.assertFalse(pkg.agent_execution["fundamental"].is_valid)

    def test_cross_agent_conflict_detection(self):
        fund_mock = MagicMock()
        tech_mock = MagicMock()
        news_mock = MagicMock()
        risk_mock = MagicMock()

        fund_mock.analyze.return_value = _make_fundamental(score=80.0, rating="Strong")
        tech_mock.analyze.return_value = _make_technical(trend="Bearish (Downward)", score=32.0)
        news_mock.analyze.return_value = _make_news(avg_score=0.5, label="Bullish")
        risk_mock.analyze.return_value = _make_risk(risk_level="High", risk_score=74.0)

        supervisor = SupervisorAgent(
            fundamental_agent=fund_mock,
            technical_agent=tech_mock,
            news_agent=news_mock,
            risk_agent=risk_mock,
        )
        pkg = supervisor.run(ticker="INFY", exchange="NSE")

        self.assertGreaterEqual(len(pkg.conflicts), 2)
        self.assertTrue(any("Fundamental strength" in c.description for c in pkg.conflicts))
        self.assertTrue(any("Positive news sentiment" in c.description for c in pkg.conflicts))

    def test_query_resolution_and_selective_agents(self):
        fund_mock = MagicMock()
        tech_mock = MagicMock()
        news_mock = MagicMock()
        risk_mock = MagicMock()

        tech_mock.analyze.return_value = _make_technical()
        risk_mock.analyze.return_value = _make_risk()

        supervisor = SupervisorAgent(
            fundamental_agent=fund_mock,
            technical_agent=tech_mock,
            news_agent=news_mock,
            risk_agent=risk_mock,
        )
        pkg = supervisor.run(query="Analyze Infosys only technical and risk")

        self.assertEqual(pkg.ticker, "INFY.NS")
        self.assertEqual(pkg.planned_agents, ["technical", "risk"])
        self.assertEqual(pkg.agent_execution["fundamental"].status, "skipped")
        self.assertEqual(pkg.agent_execution["news"].status, "skipped")
        fund_mock.analyze.assert_not_called()
        news_mock.analyze.assert_not_called()

    def test_invalid_empty_request(self):
        supervisor = SupervisorAgent()
        pkg = supervisor.run(ticker="", query="")
        self.assertEqual(pkg.workflow_status, "failed")
        self.assertFalse(pkg.ready_for_report)


class TestSupervisorAgentLive(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.supervisor = SupervisorAgent(default_max_retries=1)
        cls.client = TestClient(app)

    def test_live_two_companies_infy_and_aapl(self):
        # Company 1: Infosys (NSE) via SupervisorAgent
        infy_pkg = self.supervisor.run(ticker="INFY", exchange="NSE", period="6mo")
        self.assertEqual(infy_pkg.ticker, "INFY.NS")
        self.assertIn(infy_pkg.workflow_status, ("completed", "partial_success"))
        self.assertTrue(infy_pkg.ready_for_report)

        # Company 2: Apple (NASDAQ) via FastAPI /api/agents/supervisor
        resp = self.client.get("/api/agents/supervisor?ticker=AAPL&market=NASDAQ&period=6mo&max_retries=1")
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        self.assertEqual(data["ticker"], "AAPL")
        self.assertIn(data["workflow_status"], ("completed", "partial_success"))
        self.assertTrue(data["ready_for_report"])
        self.assertIn("fundamental", data["agent_execution"])
        self.assertIn("technical", data["agent_execution"])
        self.assertIn("news", data["agent_execution"])
        self.assertIn("risk", data["agent_execution"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
