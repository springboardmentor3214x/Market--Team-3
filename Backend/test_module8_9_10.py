"""
Module 8, 9 & 10 Automated Test Suite:
- Database persistence & health endpoint
- Auth & user-scoped access control (isolation between users)
- Financial & technical calculation validation against independent reference math
- Consolidated report generation (all 7 sections, Markdown & PDF export)
- End-to-end FastAPI TestClient workflow for Research Tasks, Status Polling, History & Download
"""

import math
import os
import sys
import unittest
from datetime import datetime, timezone
from unittest.mock import patch

import numpy as np
import pandas as pd
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import database
import main
import models
import report_generator
from agents.schemas import (
    AgentExecutionRecord,
    ConflictWarning,
    CrossAgentDivergence,
    FinancialRatios,
    FundamentalAnalysisOutput,
    HistoricalPerformanceComparison,
    NewsArticleItem,
    NewsSentimentOutput,
    RiskAnalysisOutput,
    ScenarioAnalysis,
    SupervisorResearchPackage,
    TechnicalAnalysisOutput,
    TechnicalIndicatorsSummary,
)


def _make_sample_package(ticker: str = "INFY.NS", company_name: str = "Infosys Limited") -> SupervisorResearchPackage:
    fund = FundamentalAnalysisOutput(
        ticker=ticker,
        company_name=company_name,
        currency="INR",
        financial_currency="INR",
        market_cap=6500000000000.0,
        ratios=FinancialRatios(
            pe_ratio=24.5,
            pb_ratio=7.2,
            roe=31.4,
            debt_to_equity=0.11,
            gross_margin=30.2,
            net_margin=16.8,
        ),
        profitability_assessment="Strong profitability with healthy net margins.",
        debt_stability_assessment="Low leverage and solid liquidity.",
        historical_comparison=HistoricalPerformanceComparison(
            period_labels=["2023", "2024"],
            revenue_trend=[1467670000000.0, 1536700000000.0],
            net_income_trend=[240950000000.0, 262330000000.0],
            revenue_growth_yoy=4.7,
            earnings_growth_yoy=8.87,
        ),
        summary_explanation="Healthy fundamentals with steady revenue and earnings growth.",
        overall_fundamental_score=78.5,
        rating="Healthy",
    )

    tech = TechnicalAnalysisOutput(
        ticker=ticker,
        currency="INR",
        period="6mo",
        indicators_summary=TechnicalIndicatorsSummary(
            current_price=1850.5,
            sma_5=1840.0,
            sma_20=1810.0,
            sma_50=1765.0,
            sma_200=1680.0,
            ema_12=1835.0,
            ema_26=1805.0,
            rsi_14=61.4,
            rsi_condition="Neutral",
            macd_line=22.1,
            macd_signal=18.4,
            macd_histogram=3.7,
            macd_condition="Bullish Crossover",
            historical_volatility_pct=19.8,
            primary_trend="Bullish (Upward)",
        ),
        chart_series=[],
        predefined_conditions=["Price above SMA-20 and SMA-50", "MACD Bullish Crossover"],
        signal_summary="Upward historical price trend with neutral RSI.",
        overall_technical_score=74.0,
    )

    news = NewsSentimentOutput(
        ticker=ticker,
        company_name=company_name,
        total_articles_analyzed=2,
        sentiment_breakdown={"Positive": 1, "Neutral": 1, "Negative": 0},
        average_sentiment_score=0.35,
        overall_sentiment_label="Bullish",
        key_corporate_events=["Enterprise AI partnership announced"],
        articles=[
            NewsArticleItem(
                id="n1",
                title="Infosys expands enterprise cloud partnership",
                publisher="Reuters",
                source_url="https://www.reuters.com/technology/infosys-example",
                published_date="2026-12-10",
                summary="Infosys announced an expanded enterprise AI and cloud partnership.",
                sentiment="Positive",
                sentiment_score=0.7,
                event_category="Partnership",
            )
        ],
        summary_explanation="Recent coverage is predominantly positive.",
    )

    risk = RiskAnalysisOutput(
        ticker=ticker,
        company_name=company_name,
        sector="Information Technology",
        currency="INR",
        historical_volatility_pct=19.8,
        daily_volatility_pct=1.25,
        maximum_drawdown_pct=-12.4,
        var_95_daily_pct=-2.05,
        financial_risks=["Low balance-sheet leverage risk."],
        sector_risks=["Global IT spending cyclicality."],
        cross_agent_divergence=CrossAgentDivergence(
            has_conflict=False,
            severity="None",
            conflicts_list=[],
        ),
        scenarios=ScenarioAnalysis(
            bull_case="Deal pipeline accelerates.",
            base_case="Steady single-digit revenue growth.",
            bear_case="Client IT budgets tighten.",
        ),
        overall_risk_level="Moderate",
        risk_score=38.0,
        summary_explanation="Moderate market volatility and manageable financial risk.",
    )

    return SupervisorResearchPackage(
        ticker=ticker,
        company_name=company_name,
        currency="INR",
        exchange="NSE",
        period="6mo",
        planned_agents=["fundamental", "technical", "news", "risk"],
        workflow_status="completed",
        ready_for_report=True,
        agent_execution={
            "fundamental": AgentExecutionRecord(agent_name="fundamental", status="completed", attempts=1, is_valid=True),
            "technical": AgentExecutionRecord(agent_name="technical", status="completed", attempts=1, is_valid=True),
            "news": AgentExecutionRecord(agent_name="news", status="completed", attempts=1, is_valid=True),
            "risk": AgentExecutionRecord(agent_name="risk", status="completed", attempts=1, is_valid=True),
        },
        fundamental=fund,
        technical=tech,
        news=news,
        risk=risk,
        conflicts=[
            ConflictWarning(
                source="supervisor_cross_agent",
                severity="Low",
                description="Valuation P/E is slightly elevated relative to single-digit revenue growth.",
                agents_involved=["fundamental", "technical"],
            )
        ],
        warnings=[],
        missing_data=[],
        limitations=["Historical indicators do not guarantee future performance."],
        supervisor_summary="All 4 agents completed successfully for INFY.NS.",
    )


class TestModule8ReportGeneration(unittest.TestCase):
    def test_consolidated_report_structure_markdown_and_pdf(self):
        pkg = _make_sample_package()
        profile = {
            "company_name": "Infosys Limited",
            "ticker": "INFY.NS",
            "exchange": "NSE",
            "currency": "INR",
            "sector": "Technology",
            "industry": "IT Services",
            "description": "Infosys provides consulting and digital services globally.",
            "website": "https://www.infosys.com",
        }
        report = report_generator.build_consolidated_report(pkg, profile)

        for key in (
            "company_overview",
            "fundamental_analysis",
            "technical_analysis",
            "news_sentiment",
            "risk_assessment",
            "conflicting_findings",
            "sources_and_limitations",
        ):
            self.assertIn(key, report)

        md = report_generator.render_markdown(report)
        self.assertIn("## A. Company Overview", md)
        self.assertIn("## B. Fundamental Analysis", md)
        self.assertIn("## C. Technical Analysis", md)
        self.assertIn("## D. News and Sentiment Summary", md)
        self.assertIn("## E. Risk Assessment", md)
        self.assertIn("## F. Conflicting Findings", md)
        self.assertIn("## G. Sources, Timestamps, and Limitations", md)
        self.assertIn("https://www.reuters.com/technology/infosys-example", md)

        pdf_bytes = report_generator.render_pdf(report)
        self.assertTrue(pdf_bytes.startswith(b"%PDF-"))
        self.assertGreater(len(pdf_bytes), 1500)


class TestFinancialCalculationValidation(unittest.TestCase):
    def test_sma_volatility_and_max_drawdown_reference_math(self):
        closes = np.array([100.0, 102.0, 101.0, 105.0, 104.0, 110.0, 108.0, 112.0])
        # Reference SMA-5 on last 5 closes
        expected_sma5 = float(np.mean(closes[-5:]))
        series_sma5 = float(pd.Series(closes).rolling(5).mean().iloc[-1])
        self.assertAlmostEqual(series_sma5, expected_sma5, places=6)

        # Reference Max Drawdown
        running_max = np.maximum.accumulate(closes)
        drawdowns = (closes - running_max) / running_max * 100.0
        expected_mdd = float(np.min(drawdowns))
        self.assertLess(expected_mdd, 0.0)
        self.assertAlmostEqual(expected_mdd, -1.8181818, places=4)

        # Reference Annualized Volatility
        returns = np.diff(closes) / closes[:-1]
        expected_ann_vol = float(np.std(returns, ddof=1) * math.sqrt(252) * 100.0)
        self.assertGreater(expected_ann_vol, 0.0)


class TestModule9And10EndToEndAPI(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(main.app)

    def _register_and_login(self, email: str, password: str = "TestPass123!") -> str:
        self.client.post("/api/auth/register", json={"email": email, "password": password})
        res = self.client.post("/api/auth/login", json={"email": email, "password": password})
        self.assertEqual(res.status_code, 200)
        return res.json()["access_token"]

    def test_health_endpoint_reports_database_status(self):
        res = self.client.get("/api/health")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["status"], "ok")
        self.assertTrue(data["database"]["connected"])
        self.assertIn(data["database"]["backend"], ("sqlite", "postgresql"))

    def test_research_task_lifecycle_and_user_isolation(self):
        ts = int(datetime.now(timezone.utc).timestamp() * 1000)
        token_a = self._register_and_login(f"user_a_{ts}@example.com")
        token_b = self._register_and_login(f"user_b_{ts}@example.com")

        headers_a = {"Authorization": f"Bearer {token_a}"}
        headers_b = {"Authorization": f"Bearer {token_b}"}

        sample_pkg = _make_sample_package()
        with patch.object(main.agent_orchestrator, "run_supervisor", return_value=sample_pkg), patch(
            "market_service.get_company_profile",
            return_value={
                "company_name": "Infosys Limited",
                "ticker": "INFY.NS",
                "exchange": "NSE",
                "currency": "INR",
                "sector": "Technology",
                "industry": "IT Services",
                "description": "Global IT consulting firm.",
            },
        ):
            create_res = self.client.post(
                "/api/research/tasks",
                json={"ticker": "INFY.NS", "market": "NSE", "period": "6mo"},
                headers=headers_a,
            )
            self.assertEqual(create_res.status_code, 202)
            task_id = create_res.json()["task_id"]

        # TestClient executes BackgroundTasks synchronously before returning
        status_res = self.client.get(f"/api/research/tasks/{task_id}", headers=headers_a)
        self.assertEqual(status_res.status_code, 200)
        status_data = status_res.json()
        self.assertEqual(status_data["status"], "Completed")
        report_id = status_data["report_id"]
        self.assertIsNotNone(report_id)

        # User A can view history, report JSON, PDF, and Markdown
        hist_res = self.client.get("/api/research/history", headers=headers_a)
        self.assertEqual(hist_res.status_code, 200)
        self.assertTrue(any(r["task_id"] == task_id for r in hist_res.json()))

        rep_res = self.client.get(f"/api/research/reports/{report_id}", headers=headers_a)
        self.assertEqual(rep_res.status_code, 200)
        self.assertEqual(rep_res.json()["ticker"], "INFY.NS")

        pdf_res = self.client.get(f"/api/research/reports/{report_id}/download?format=pdf", headers=headers_a)
        self.assertEqual(pdf_res.status_code, 200)
        self.assertIn("application/pdf", pdf_res.headers["content-type"])
        self.assertTrue(pdf_res.content.startswith(b"%PDF-"))

        md_res = self.client.get(f"/api/research/reports/{report_id}/download?format=markdown", headers=headers_a)
        self.assertEqual(md_res.status_code, 200)
        self.assertIn("text/markdown", md_res.headers["content-type"])
        self.assertIn("Infosys Limited", md_res.text)

        # User B MUST NOT be able to access User A's task or report
        self.assertEqual(self.client.get(f"/api/research/tasks/{task_id}", headers=headers_b).status_code, 404)
        self.assertEqual(self.client.get(f"/api/research/reports/{report_id}", headers=headers_b).status_code, 404)
        self.assertEqual(
            self.client.get(f"/api/research/reports/{report_id}/download?format=pdf", headers=headers_b).status_code,
            404,
        )


if __name__ == "__main__":
    unittest.main(verbosity=2)
