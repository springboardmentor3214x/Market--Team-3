"""
Module 7: Supervisor Agent and Multi-Agent Orchestration (LangGraph)

Coordinates the four independent specialized AI agents:
1. Fundamental Analysis Agent
2. Technical Analysis Agent
3. News & Sentiment Analysis Agent
4. Risk Analysis Agent

Uses a LangGraph StateGraph with:
- Request parsing and execution planning (supervisor_plan)
- Parallel fan-out to primary analysis agents (fundamental, technical, news)
- Output schema & completeness validation (supervisor_validate_primary, supervisor_validate_risk)
- Bounded retries on transient failures or invalid/incomplete outputs
- Dependent execution of Risk Analysis Agent using validated upstream outputs
- Cross-agent conflict detection, warning preservation, and explicit limitation reporting
- Structured output packaging (SupervisorResearchPackage) for Module 8 report generation
"""

from __future__ import annotations

import math
import operator
import re
from datetime import datetime, timezone
from typing import Annotated, Any, Dict, List, Optional, TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.types import Send
from pydantic import ValidationError

from agents.fundamental_agent import FundamentalAnalysisAgent
from agents.news_agent import NewsSentimentAnalysisAgent
from agents.risk_agent import RiskAnalysisAgent
from agents.schemas import (
    AgentExecutionRecord,
    ConflictWarning,
    FundamentalAnalysisOutput,
    NewsSentimentOutput,
    RiskAnalysisOutput,
    SupervisorResearchPackage,
    SupervisorWorkflowLogEntry,
    TechnicalAnalysisOutput,
)
from agents.technical_agent import TechnicalAnalysisAgent
from providers.yfinance_provider import COMMON_STOCKS


VALID_AGENTS = ("fundamental", "technical", "news", "risk")
PRIMARY_AGENTS = ("fundamental", "technical", "news")


def _merge_dicts(left: Optional[Dict[str, Any]], right: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Reducer for merging dictionary updates from parallel LangGraph nodes."""
    merged = dict(left or {})
    if right:
        merged.update(right)
    return merged


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _log_entry(step: str, node: str, status: str, message: str) -> Dict[str, Any]:
    return {
        "step": step,
        "node": node,
        "status": status,
        "message": message,
        "timestamp": _utc_now(),
    }


def _is_valid_score(val: Any) -> bool:
    if val is None or not isinstance(val, (int, float)):
        return False
    return not (math.isnan(val) or math.isinf(val)) and 0.0 <= float(val) <= 100.0


class SupervisorGraphState(TypedDict):
    """Shared LangGraph workflow state across all Supervisor and Agent nodes."""
    # Request inputs
    ticker: str
    exchange: str
    period: str
    query: Optional[str]
    requested_agents: Optional[List[str]]
    max_retries: int

    # Planning & metadata
    resolved_ticker: str
    company_name: str
    currency: str
    planned_agents: List[str]
    request_error: Optional[str]

    # Per-agent execution tracking & outputs (merged across parallel nodes)
    agent_execution: Annotated[Dict[str, Dict[str, Any]], _merge_dicts]
    outputs: Annotated[Dict[str, Any], _merge_dicts]

    # Retry control
    primary_retry_targets: List[str]
    risk_retry_needed: bool

    # Validation, conflicts, warnings, limitations
    conflicts: List[Dict[str, Any]]
    warnings: Annotated[List[str], operator.add]
    missing_data: Annotated[List[str], operator.add]
    limitations: Annotated[List[str], operator.add]
    execution_log: Annotated[List[Dict[str, Any]], operator.add]

    # Final package
    workflow_status: str
    ready_for_report: bool
    supervisor_summary: str


class SupervisorAgent:
    """
    Central LangGraph coordinator for multi-agent stock research.
    Keeps all four individual agents decoupled while managing planning,
    execution tracking, schema/completeness validation, bounded retries,
    conflict detection, and failure-safe packaging for Module 8.
    """

    def __init__(
        self,
        fundamental_agent: Optional[FundamentalAnalysisAgent] = None,
        technical_agent: Optional[TechnicalAnalysisAgent] = None,
        news_agent: Optional[NewsSentimentAnalysisAgent] = None,
        risk_agent: Optional[RiskAnalysisAgent] = None,
        default_max_retries: int = 2,
    ):
        self.fundamental_agent = fundamental_agent or FundamentalAnalysisAgent()
        self.technical_agent = technical_agent or TechnicalAnalysisAgent()
        self.news_agent = news_agent or NewsSentimentAnalysisAgent()
        self.risk_agent = risk_agent or RiskAnalysisAgent()
        self.default_max_retries = max(0, min(3, default_max_retries))
        self.graph = self._build_graph()

    # -------------------------------------------------------------------------
    # Graph Construction
    # -------------------------------------------------------------------------

    def _build_graph(self):
        builder = StateGraph(SupervisorGraphState)

        # Register nodes
        builder.add_node("supervisor_plan", self._node_supervisor_plan)
        builder.add_node("fundamental_node", self._node_fundamental)
        builder.add_node("technical_node", self._node_technical)
        builder.add_node("news_node", self._node_news)
        builder.add_node("supervisor_validate_primary", self._node_validate_primary)
        builder.add_node("risk_node", self._node_risk)
        builder.add_node("supervisor_validate_risk", self._node_validate_risk)
        builder.add_node("supervisor_finalize", self._node_finalize)

        # Entry edge
        builder.add_edge(START, "supervisor_plan")

        # Plan -> parallel primary agents, or risk, or finalize on invalid request
        builder.add_conditional_edges(
            "supervisor_plan",
            self._route_after_plan,
            ["fundamental_node", "technical_node", "news_node", "risk_node", "supervisor_finalize"],
        )

        # Primary agents converge to primary validator
        builder.add_edge("fundamental_node", "supervisor_validate_primary")
        builder.add_edge("technical_node", "supervisor_validate_primary")
        builder.add_edge("news_node", "supervisor_validate_primary")

        # Primary validator -> retry failed primary agents, or proceed to risk, or finalize
        builder.add_conditional_edges(
            "supervisor_validate_primary",
            self._route_after_primary_validation,
            ["fundamental_node", "technical_node", "news_node", "risk_node", "supervisor_finalize"],
        )

        # Risk agent -> risk validator -> retry risk or finalize
        builder.add_edge("risk_node", "supervisor_validate_risk")
        builder.add_conditional_edges(
            "supervisor_validate_risk",
            self._route_after_risk_validation,
            {
                "retry_risk": "risk_node",
                "finalize": "supervisor_finalize",
            },
        )

        builder.add_edge("supervisor_finalize", END)

        return builder.compile()

    # -------------------------------------------------------------------------
    # Request Understanding & Planning
    # -------------------------------------------------------------------------

    def _resolve_request(
        self,
        ticker: str,
        exchange: str,
        query: Optional[str],
        requested_agents: Optional[List[str]],
    ) -> tuple[str, str, str, str, List[str], Optional[str]]:
        clean_ticker = (ticker or "").strip().upper()
        clean_exchange = (exchange or "NSE").strip().upper()
        if clean_exchange not in ("NSE", "BSE", "NYSE", "NASDAQ"):
            clean_exchange = "NSE"

        # Try resolving ticker from natural-language query if ticker is empty
        if not clean_ticker and query:
            q_upper = query.strip().upper()
            for stock in COMMON_STOCKS:
                stock_ticker = stock["ticker"].upper()
                base_symbol = stock_ticker.split(".")[0]
                first_name_word = stock["name"].split()[0].upper() if stock.get("name") else ""
                if (
                    base_symbol in q_upper
                    or stock["name"].upper() in q_upper
                    or (len(first_name_word) >= 4 and first_name_word in q_upper)
                ):
                    clean_ticker = stock_ticker
                    clean_exchange = stock.get("exchange", clean_exchange)
                    break
            if not clean_ticker:
                # Fallback: look for uppercase-like ticker token (2-6 chars)
                tokens = re.findall(r"\b[A-Z]{2,6}(?:\.(?:NS|BO))?\b", q_upper)
                stopwords = {
                    "THE", "AND", "FOR", "WITH", "FROM", "ABOUT", "STOCK", "RISK",
                    "NEWS", "ANALYZE", "RESEARCH", "ONLY", "JUST", "SHOW", "CHECK",
                    "GET", "REPORT", "TECH", "FUND",
                }
                candidates = [t for t in tokens if t not in stopwords]
                if candidates:
                    clean_ticker = candidates[0]

        if not clean_ticker:
            return "", "", clean_exchange, "INR", [], "No valid stock ticker or company name could be resolved from the request."

        if clean_exchange in ("NSE", "BSE") and not (clean_ticker.endswith(".NS") or clean_ticker.endswith(".BO")):
            full_ticker = f"{clean_ticker}.NS" if clean_exchange == "NSE" else f"{clean_ticker}.BO"
        else:
            full_ticker = clean_ticker

        matched = next((s for s in COMMON_STOCKS if s["ticker"].upper() == full_ticker.upper()), None)
        company_name = matched["name"] if matched else clean_ticker
        currency = matched["currency"] if matched else ("INR" if clean_exchange in ("NSE", "BSE") else "USD")

        # Determine which agents need to run
        if requested_agents:
            planned = [a.strip().lower() for a in requested_agents if a.strip().lower() in VALID_AGENTS]
            # Preserve canonical order and deduplicate
            planned = [a for a in VALID_AGENTS if a in planned]
        elif query:
            q_low = query.lower()
            explicit = []
            if any(k in q_low for k in ("fundamental", "revenue", "earnings", "ratio", "balance sheet")):
                explicit.append("fundamental")
            if any(k in q_low for k in ("technical", "rsi", "macd", "sma", "ema", "chart", "price trend")):
                explicit.append("technical")
            if any(k in q_low for k in ("news", "sentiment", "headline", "announcement")):
                explicit.append("news")
            if any(k in q_low for k in ("risk", "volatility", "drawdown")):
                explicit.append("risk")
            # Default to full 4-agent suite unless user explicitly narrowed to specific agents
            if explicit and any(word in q_low for word in ("only", "just", "specifically")):
                planned = explicit
            else:
                planned = list(VALID_AGENTS)
        else:
            planned = list(VALID_AGENTS)

        if not planned:
            return full_ticker, company_name, clean_exchange, currency, [], "No valid analysis agents were selected for execution."

        return full_ticker, company_name, clean_exchange, currency, planned, None

    def _node_supervisor_plan(self, state: SupervisorGraphState) -> Dict[str, Any]:
        max_retries = max(0, min(3, state.get("max_retries", self.default_max_retries)))
        full_ticker, company_name, exchange, currency, planned, err = self._resolve_request(
            ticker=state.get("ticker", ""),
            exchange=state.get("exchange", "NSE"),
            query=state.get("query"),
            requested_agents=state.get("requested_agents"),
        )

        execution_records: Dict[str, Dict[str, Any]] = {}
        for agent_name in VALID_AGENTS:
            execution_records[agent_name] = AgentExecutionRecord(
                agent_name=agent_name,
                status="pending" if agent_name in planned else "skipped",
                attempts=0,
                max_retries=max_retries,
                is_valid=False,
            ).model_dump()

        if err:
            return {
                "resolved_ticker": full_ticker,
                "company_name": company_name or "Unknown",
                "exchange": exchange,
                "currency": currency,
                "planned_agents": [],
                "request_error": err,
                "agent_execution": execution_records,
                "workflow_status": "failed",
                "ready_for_report": False,
                "limitations": [err],
                "execution_log": [_log_entry("plan", "supervisor_plan", "failed", err)],
            }

        return {
            "resolved_ticker": full_ticker,
            "company_name": company_name,
            "exchange": exchange,
            "currency": currency,
            "planned_agents": planned,
            "request_error": None,
            "max_retries": max_retries,
            "agent_execution": execution_records,
            "primary_retry_targets": [],
            "risk_retry_needed": False,
            "execution_log": [
                _log_entry(
                    "plan",
                    "supervisor_plan",
                    "completed",
                    f"Planned workflow for {full_ticker} ({exchange}, {state.get('period', '6mo')}): agents={planned}, max_retries={max_retries}",
                )
            ],
        }

    def _route_after_plan(self, state: SupervisorGraphState):
        if state.get("request_error") or not state.get("planned_agents"):
            return "supervisor_finalize"

        planned = state["planned_agents"]
        primary_sends = []
        for agent_name in PRIMARY_AGENTS:
            if agent_name in planned:
                primary_sends.append(Send(f"{agent_name}_node", state))

        if primary_sends:
            return primary_sends
        if "risk" in planned:
            return "risk_node"
        return "supervisor_finalize"

    # -------------------------------------------------------------------------
    # Independent Agent Execution Nodes
    # -------------------------------------------------------------------------

    def _run_agent_node(self, state: SupervisorGraphState, agent_name: str, fn) -> Dict[str, Any]:
        prev_record = dict(state.get("agent_execution", {}).get(agent_name, {}))
        attempts = int(prev_record.get("attempts", 0)) + 1
        max_retries = int(prev_record.get("max_retries", state.get("max_retries", self.default_max_retries)))
        started_at = prev_record.get("started_at") or _utc_now()

        try:
            result = fn()
            record = AgentExecutionRecord(
                agent_name=agent_name,
                status="running",
                attempts=attempts,
                max_retries=max_retries,
                is_valid=False,
                started_at=started_at,
                completed_at=_utc_now(),
            ).model_dump()
            return {
                "agent_execution": {agent_name: record},
                "outputs": {agent_name: result},
                "execution_log": [
                    _log_entry("execute", f"{agent_name}_node", "completed", f"{agent_name} agent attempt {attempts} returned output.")
                ],
            }
        except Exception as exc:
            err_msg = f"{type(exc).__name__}: {str(exc)}"
            record = AgentExecutionRecord(
                agent_name=agent_name,
                status="failed",
                attempts=attempts,
                max_retries=max_retries,
                is_valid=False,
                error_message=err_msg,
                started_at=started_at,
                completed_at=_utc_now(),
            ).model_dump()
            return {
                "agent_execution": {agent_name: record},
                "outputs": {agent_name: None},
                "execution_log": [
                    _log_entry("execute", f"{agent_name}_node", "failed", f"{agent_name} agent attempt {attempts} failed: {err_msg}")
                ],
            }

    def _node_fundamental(self, state: SupervisorGraphState) -> Dict[str, Any]:
        ticker = state["resolved_ticker"]
        exchange = state["exchange"]
        return self._run_agent_node(
            state,
            "fundamental",
            lambda: self.fundamental_agent.analyze(ticker=ticker, exchange=exchange),
        )

    def _node_technical(self, state: SupervisorGraphState) -> Dict[str, Any]:
        ticker = state["resolved_ticker"]
        exchange = state["exchange"]
        period = state.get("period", "6mo")
        return self._run_agent_node(
            state,
            "technical",
            lambda: self.technical_agent.analyze(ticker=ticker, exchange=exchange, period=period),
        )

    def _node_news(self, state: SupervisorGraphState) -> Dict[str, Any]:
        ticker = state["resolved_ticker"]
        exchange = state["exchange"]
        return self._run_agent_node(
            state,
            "news",
            lambda: self.news_agent.analyze(ticker=ticker, exchange=exchange),
        )

    def _node_risk(self, state: SupervisorGraphState) -> Dict[str, Any]:
        ticker = state["resolved_ticker"]
        exchange = state["exchange"]
        period = state.get("period", "6mo")
        outputs = state.get("outputs", {})
        agent_exec = state.get("agent_execution", {})

        # Only pass validated outputs to Risk Agent; never pass invalid/unvalidated data
        fund_out = outputs.get("fundamental") if agent_exec.get("fundamental", {}).get("is_valid") else None
        tech_out = outputs.get("technical") if agent_exec.get("technical", {}).get("is_valid") else None
        news_out = outputs.get("news") if agent_exec.get("news", {}).get("is_valid") else None

        return self._run_agent_node(
            state,
            "risk",
            lambda: self.risk_agent.analyze(
                ticker=ticker,
                exchange=exchange,
                period=period,
                fundamental_output=fund_out,
                technical_output=tech_out,
                news_output=news_out,
            ),
        )

    # -------------------------------------------------------------------------
    # Output Validation & Bounded Retry Routing
    # -------------------------------------------------------------------------

    def _validate_agent_output(
        self, agent_name: str, raw_output: Any
    ) -> tuple[bool, bool, List[str], List[str], Optional[Any]]:
        """
        Validates an agent's output for schema conformance and completeness.
        Returns: (is_valid, should_retry, validation_issues, missing_fields, validated_model)
        """
        schema_map = {
            "fundamental": FundamentalAnalysisOutput,
            "technical": TechnicalAnalysisOutput,
            "news": NewsSentimentOutput,
            "risk": RiskAnalysisOutput,
        }
        expected_cls = schema_map[agent_name]

        if raw_output is None:
            return False, True, ["Agent returned no output."], [], None

        try:
            if isinstance(raw_output, expected_cls):
                model = raw_output
            elif isinstance(raw_output, dict):
                model = expected_cls.model_validate(raw_output)
            else:
                return False, True, [f"Unexpected output type: {type(raw_output).__name__}"], [], None
        except ValidationError as ve:
            return False, True, [f"Schema validation error: {ve.error_count()} invalid fields."], [], None

        issues: List[str] = []
        missing: List[str] = []

        if agent_name == "fundamental":
            if not _is_valid_score(model.overall_fundamental_score):
                issues.append("Invalid overall_fundamental_score (must be 0-100).")
            if not model.summary_explanation or not model.summary_explanation.strip():
                issues.append("Missing fundamental summary_explanation.")
            missing.extend(model.missing_data_fields or [])
            # Check if all ratios are null AND no historical revenue/income
            ratio_vals = [v for v in model.ratios.model_dump().values() if v is not None]
            has_hist = bool(model.historical_comparison.revenue_trend or model.historical_comparison.net_income_trend)
            if not ratio_vals and not has_hist:
                issues.append("No financial ratios or historical financial statements retrieved.")
                return False, True, issues, missing, model

        elif agent_name == "technical":
            if not _is_valid_score(model.overall_technical_score):
                issues.append("Invalid overall_technical_score (must be 0-100).")
            if not model.chart_series:
                issues.append("Technical chart_series is empty.")
            if model.indicators_summary.current_price <= 0:
                issues.append("Technical current_price must be positive.")
            if not model.signal_summary or not model.signal_summary.strip():
                issues.append("Missing technical signal_summary.")

        elif agent_name == "news":
            if not model.summary_explanation or not model.summary_explanation.strip():
                issues.append("Missing news summary_explanation.")
            if model.total_articles_analyzed == 0:
                # News unavailability is not fabricated; mark as incomplete/limited
                missing.append("recent_news_articles")
                return True, False, [], missing, model

        elif agent_name == "risk":
            if not _is_valid_score(model.risk_score):
                issues.append("Invalid risk_score (must be 0-100).")
            if not model.summary_explanation or not model.summary_explanation.strip():
                issues.append("Missing risk summary_explanation.")
            if model.volatility_details is None:
                missing.append("volatility_details")
            if model.drawdown_details is None:
                missing.append("drawdown_details")
            missing.extend(model.missing_or_outdated_info or [])

        is_valid = len(issues) == 0
        should_retry = not is_valid
        return is_valid, should_retry, issues, missing, model

    def _node_validate_primary(self, state: SupervisorGraphState) -> Dict[str, Any]:
        planned = state.get("planned_agents", [])
        agent_exec = dict(state.get("agent_execution", {}))
        outputs = dict(state.get("outputs", {}))

        retry_targets: List[str] = []
        updated_exec: Dict[str, Dict[str, Any]] = {}
        updated_outputs: Dict[str, Any] = {}
        warnings: List[str] = []
        missing_data: List[str] = []
        limitations: List[str] = []
        logs: List[Dict[str, Any]] = []

        for agent_name in PRIMARY_AGENTS:
            if agent_name not in planned:
                continue

            rec = dict(agent_exec.get(agent_name, {}))
            attempts = int(rec.get("attempts", 0))
            max_retries = int(rec.get("max_retries", self.default_max_retries))
            raw_out = outputs.get(agent_name)
            prior_err = rec.get("error_message")

            is_valid, should_retry, issues, missing, validated_model = self._validate_agent_output(agent_name, raw_out)

            if is_valid:
                status = "incomplete" if missing else "completed"
                rec["status"] = status
                rec["is_valid"] = True
                rec["validation_issues"] = []
                rec["missing_fields"] = missing
                rec["error_message"] = None
                updated_outputs[agent_name] = validated_model

                if missing:
                    msg = f"{agent_name} completed with missing/unavailable fields: {', '.join(missing[:5])}"
                    missing_data.append(msg)
                    if agent_name == "news" and "recent_news_articles" in missing:
                        limitations.append("Recent news articles could not be retrieved; no news sentiment was fabricated.")
                logs.append(_log_entry("validate", "supervisor_validate_primary", status, f"{agent_name} validated ({status})."))
            else:
                issue_text = prior_err or "; ".join(issues) or "Validation failed"
                if should_retry and attempts <= max_retries:
                    rec["status"] = "retrying"
                    rec["is_valid"] = False
                    rec["validation_issues"] = issues
                    retry_targets.append(agent_name)
                    logs.append(
                        _log_entry(
                            "validate",
                            "supervisor_validate_primary",
                            "retrying",
                            f"{agent_name} failed validation ({issue_text}); scheduling retry {attempts}/{max_retries}.",
                        )
                    )
                else:
                    rec["status"] = "failed"
                    rec["is_valid"] = False
                    rec["validation_issues"] = issues
                    rec["error_message"] = issue_text
                    updated_outputs[agent_name] = None
                    warn = f"{agent_name.capitalize()} agent failed after {attempts} attempt(s): {issue_text}"
                    warnings.append(warn)
                    limitations.append(f"{agent_name.capitalize()} analysis unavailable due to execution/data failure.")
                    logs.append(_log_entry("validate", "supervisor_validate_primary", "failed", warn))

            updated_exec[agent_name] = rec

        return {
            "agent_execution": updated_exec,
            "outputs": updated_outputs,
            "primary_retry_targets": retry_targets,
            "warnings": warnings,
            "missing_data": missing_data,
            "limitations": limitations,
            "execution_log": logs,
        }

    def _route_after_primary_validation(self, state: SupervisorGraphState):
        retry_targets = state.get("primary_retry_targets", [])
        if retry_targets:
            return [Send(f"{agent_name}_node", state) for agent_name in retry_targets]
        if "risk" in state.get("planned_agents", []):
            return "risk_node"
        return "supervisor_finalize"

    def _node_validate_risk(self, state: SupervisorGraphState) -> Dict[str, Any]:
        rec = dict(state.get("agent_execution", {}).get("risk", {}))
        attempts = int(rec.get("attempts", 0))
        max_retries = int(rec.get("max_retries", self.default_max_retries))
        raw_out = state.get("outputs", {}).get("risk")
        prior_err = rec.get("error_message")

        is_valid, should_retry, issues, missing, validated_model = self._validate_agent_output("risk", raw_out)
        warnings: List[str] = []
        missing_data: List[str] = []
        limitations: List[str] = []
        logs: List[Dict[str, Any]] = []

        if is_valid:
            status = "incomplete" if missing else "completed"
            rec["status"] = status
            rec["is_valid"] = True
            rec["validation_issues"] = []
            rec["missing_fields"] = missing
            rec["error_message"] = None
            if missing:
                missing_data.append(f"risk reported missing/outdated info: {', '.join(missing[:5])}")
            logs.append(_log_entry("validate", "supervisor_validate_risk", status, f"risk validated ({status})."))
            return {
                "agent_execution": {"risk": rec},
                "outputs": {"risk": validated_model},
                "risk_retry_needed": False,
                "missing_data": missing_data,
                "execution_log": logs,
            }

        issue_text = prior_err or "; ".join(issues) or "Validation failed"
        if should_retry and attempts <= max_retries:
            rec["status"] = "retrying"
            rec["is_valid"] = False
            rec["validation_issues"] = issues
            logs.append(
                _log_entry(
                    "validate",
                    "supervisor_validate_risk",
                    "retrying",
                    f"risk failed validation ({issue_text}); scheduling retry {attempts}/{max_retries}.",
                )
            )
            return {
                "agent_execution": {"risk": rec},
                "risk_retry_needed": True,
                "execution_log": logs,
            }

        rec["status"] = "failed"
        rec["is_valid"] = False
        rec["validation_issues"] = issues
        rec["error_message"] = issue_text
        warn = f"Risk agent failed after {attempts} attempt(s): {issue_text}"
        warnings.append(warn)
        limitations.append("Risk analysis unavailable due to execution/data failure.")
        logs.append(_log_entry("validate", "supervisor_validate_risk", "failed", warn))
        return {
            "agent_execution": {"risk": rec},
            "outputs": {"risk": None},
            "risk_retry_needed": False,
            "warnings": warnings,
            "limitations": limitations,
            "execution_log": logs,
        }

    def _route_after_risk_validation(self, state: SupervisorGraphState) -> str:
        return "retry_risk" if state.get("risk_retry_needed") else "finalize"

    # -------------------------------------------------------------------------
    # Conflict Detection & Final Packaging
    # -------------------------------------------------------------------------

    def _detect_cross_agent_conflicts(
        self,
        fund: Optional[FundamentalAnalysisOutput],
        tech: Optional[TechnicalAnalysisOutput],
        news: Optional[NewsSentimentOutput],
        risk: Optional[RiskAnalysisOutput],
    ) -> List[Dict[str, Any]]:
        conflicts: List[Dict[str, Any]] = []

        # 1. Preserve internal news conflicts
        if news and news.conflicting_reports_flag:
            conflicts.append(
                ConflictWarning(
                    source="news_internal",
                    severity="Medium",
                    description=news.conflicting_notes or "Conflicting news reports detected across sources.",
                    agents_involved=["news"],
                ).model_dump()
            )

        # 2. Preserve Risk Agent cross-agent divergence
        if risk and risk.cross_agent_divergence and risk.cross_agent_divergence.has_conflict:
            for desc in risk.cross_agent_divergence.conflicts_list or [risk.cross_agent_divergence.description]:
                if desc:
                    conflicts.append(
                        ConflictWarning(
                            source="risk_divergence",
                            severity=risk.cross_agent_divergence.severity or "Medium",
                            description=desc,
                            agents_involved=["fundamental", "technical", "news", "risk"],
                        ).model_dump()
                    )

        # 3. Independent Supervisor cross-agent checks (works even if Risk Agent failed/skipped)
        if fund and tech:
            trend = tech.indicators_summary.primary_trend.lower()
            if fund.overall_fundamental_score >= 65 and ("bearish" in trend or tech.overall_technical_score <= 40):
                conflicts.append(
                    ConflictWarning(
                        source="supervisor_cross_agent",
                        severity="Medium",
                        description=(
                            f"Fundamental strength (score {fund.overall_fundamental_score:.1f}, {fund.rating}) "
                            f"diverges from bearish technical trend ({tech.indicators_summary.primary_trend}, "
                            f"score {tech.overall_technical_score:.1f})."
                        ),
                        agents_involved=["fundamental", "technical"],
                    ).model_dump()
                )
            elif fund.overall_fundamental_score <= 45 and ("bullish" in trend and tech.overall_technical_score >= 65):
                conflicts.append(
                    ConflictWarning(
                        source="supervisor_cross_agent",
                        severity="High",
                        description=(
                            f"Weak fundamentals (score {fund.overall_fundamental_score:.1f}, {fund.rating}) "
                            f"conflict with bullish technical momentum ({tech.indicators_summary.primary_trend})."
                        ),
                        agents_involved=["fundamental", "technical"],
                    ).model_dump()
                )

        if news and news.total_articles_analyzed > 0 and tech:
            trend = tech.indicators_summary.primary_trend.lower()
            if news.average_sentiment_score >= 0.2 and "bearish" in trend:
                conflicts.append(
                    ConflictWarning(
                        source="supervisor_cross_agent",
                        severity="Low",
                        description=(
                            f"Positive news sentiment ({news.average_sentiment_score:+.2f}, {news.overall_sentiment_label}) "
                            f"contrasts with bearish technical trend ({tech.indicators_summary.primary_trend})."
                        ),
                        agents_involved=["news", "technical"],
                    ).model_dump()
                )
            elif news.average_sentiment_score <= -0.2 and "bullish" in trend:
                conflicts.append(
                    ConflictWarning(
                        source="supervisor_cross_agent",
                        severity="Medium",
                        description=(
                            f"Negative news sentiment ({news.average_sentiment_score:+.2f}, {news.overall_sentiment_label}) "
                            f"contrasts with bullish technical trend ({tech.indicators_summary.primary_trend})."
                        ),
                        agents_involved=["news", "technical"],
                    ).model_dump()
                )

        if fund and risk:
            if fund.overall_fundamental_score >= 70 and risk.overall_risk_level in ("High", "Elevated"):
                conflicts.append(
                    ConflictWarning(
                        source="supervisor_cross_agent",
                        severity="Medium",
                        description=(
                            f"Strong fundamental profile ({fund.rating}) coexists with {risk.overall_risk_level} "
                            f"risk profile (risk score {risk.risk_score:.1f})."
                        ),
                        agents_involved=["fundamental", "risk"],
                    ).model_dump()
                )

        # Deduplicate by description
        seen = set()
        unique_conflicts = []
        for c in conflicts:
            key = c["description"].strip().lower()
            if key not in seen:
                seen.add(key)
                unique_conflicts.append(c)
        return unique_conflicts

    def _node_finalize(self, state: SupervisorGraphState) -> Dict[str, Any]:
        if state.get("request_error"):
            return {
                "workflow_status": "failed",
                "ready_for_report": False,
                "conflicts": [],
                "supervisor_summary": f"Supervisor halted workflow: {state['request_error']}",
                "execution_log": [_log_entry("finalize", "supervisor_finalize", "failed", state["request_error"])],
            }

        planned = state.get("planned_agents", [])
        agent_exec = state.get("agent_execution", {})
        outputs = state.get("outputs", {})

        fund = outputs.get("fundamental") if agent_exec.get("fundamental", {}).get("is_valid") else None
        tech = outputs.get("technical") if agent_exec.get("technical", {}).get("is_valid") else None
        news = outputs.get("news") if agent_exec.get("news", {}).get("is_valid") else None
        risk = outputs.get("risk") if agent_exec.get("risk", {}).get("is_valid") else None

        succeeded = [a for a in planned if agent_exec.get(a, {}).get("is_valid")]
        failed = [a for a in planned if not agent_exec.get(a, {}).get("is_valid")]

        if not succeeded:
            workflow_status = "failed"
            ready_for_report = False
        elif failed:
            workflow_status = "partial_success"
            ready_for_report = True
        else:
            workflow_status = "completed"
            ready_for_report = True

        conflicts = self._detect_cross_agent_conflicts(fund, tech, news, risk)
        extra_warnings: List[str] = []
        if conflicts:
            extra_warnings.append(f"Detected {len(conflicts)} cross-agent or source conflict(s); preserved for report review.")

        # Preserve risk agent data_limitations if available
        extra_limitations: List[str] = []
        if risk and risk.data_limitations:
            extra_limitations.extend(risk.data_limitations)

        company_name = (
            (fund.company_name if fund else None)
            or (news.company_name if news else None)
            or (risk.company_name if risk else None)
            or state.get("company_name", state.get("resolved_ticker", ""))
        )
        currency = (
            (fund.currency if fund else None)
            or (tech.currency if tech else None)
            or (risk.currency if risk else None)
            or state.get("currency", "INR")
        )

        summary_parts = [
            f"Supervisor orchestration {workflow_status} for {company_name} ({state.get('resolved_ticker')}).",
            f"Executed agents: {len(succeeded)}/{len(planned)} succeeded ({', '.join(succeeded) if succeeded else 'none'}).",
        ]
        if failed:
            summary_parts.append(f"Failed agents: {', '.join(failed)}.")
        if conflicts:
            summary_parts.append(f"Conflicts flagged: {len(conflicts)}.")

        return {
            "company_name": company_name,
            "currency": currency,
            "workflow_status": workflow_status,
            "ready_for_report": ready_for_report,
            "conflicts": conflicts,
            "warnings": extra_warnings,
            "limitations": extra_limitations,
            "supervisor_summary": " ".join(summary_parts),
            "execution_log": [
                _log_entry("finalize", "supervisor_finalize", workflow_status, " ".join(summary_parts))
            ],
        }

    # -------------------------------------------------------------------------
    # Public Entrypoint
    # -------------------------------------------------------------------------

    def run(
        self,
        ticker: str = "",
        exchange: str = "NSE",
        period: str = "6mo",
        query: Optional[str] = None,
        requested_agents: Optional[List[str]] = None,
        max_retries: Optional[int] = None,
    ) -> SupervisorResearchPackage:
        """
        Executes the full LangGraph Supervisor workflow and returns a validated
        SupervisorResearchPackage ready for Module 8 report generation.
        """
        initial_state: SupervisorGraphState = {
            "ticker": ticker,
            "exchange": exchange,
            "period": period,
            "query": query,
            "requested_agents": requested_agents,
            "max_retries": self.default_max_retries if max_retries is None else max(0, min(3, max_retries)),
            "resolved_ticker": "",
            "company_name": "",
            "currency": "INR" if exchange.upper() in ("NSE", "BSE") else "USD",
            "planned_agents": [],
            "request_error": None,
            "agent_execution": {},
            "outputs": {},
            "primary_retry_targets": [],
            "risk_retry_needed": False,
            "conflicts": [],
            "warnings": [],
            "missing_data": [],
            "limitations": [],
            "execution_log": [],
            "workflow_status": "pending",
            "ready_for_report": False,
            "supervisor_summary": "",
        }

        final_state = self.graph.invoke(initial_state)

        exec_models = {
            name: AgentExecutionRecord.model_validate(rec)
            for name, rec in final_state.get("agent_execution", {}).items()
        }
        conflict_models = [
            ConflictWarning.model_validate(c)
            for c in final_state.get("conflicts", [])
        ]
        log_models = [
            SupervisorWorkflowLogEntry.model_validate(entry)
            for entry in final_state.get("execution_log", [])
        ]

        # Deduplicate string lists while preserving order
        def _dedup(items: List[str]) -> List[str]:
            return list(dict.fromkeys(i for i in items if i))

        outputs = final_state.get("outputs", {})

        return SupervisorResearchPackage(
            request_query=query,
            ticker=final_state.get("resolved_ticker") or ticker,
            company_name=final_state.get("company_name") or ticker,
            currency=final_state.get("currency", "INR"),
            exchange=final_state.get("exchange", exchange),
            period=final_state.get("period", period),
            planned_agents=final_state.get("planned_agents", []),
            workflow_status=final_state.get("workflow_status", "failed"),
            ready_for_report=bool(final_state.get("ready_for_report", False)),
            agent_execution=exec_models,
            fundamental=outputs.get("fundamental") if exec_models.get("fundamental") and exec_models["fundamental"].is_valid else None,
            technical=outputs.get("technical") if exec_models.get("technical") and exec_models["technical"].is_valid else None,
            news=outputs.get("news") if exec_models.get("news") and exec_models["news"].is_valid else None,
            risk=outputs.get("risk") if exec_models.get("risk") and exec_models["risk"].is_valid else None,
            conflicts=conflict_models,
            warnings=_dedup(final_state.get("warnings", [])),
            missing_data=_dedup(final_state.get("missing_data", [])),
            limitations=_dedup(final_state.get("limitations", [])),
            execution_log=log_models,
            supervisor_summary=final_state.get("supervisor_summary", ""),
        )
