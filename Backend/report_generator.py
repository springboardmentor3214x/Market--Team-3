"""
Module 8: AI-Powered Research Report Generation
Combines outputs from the Supervisor Agent (Fundamental, Technical, News & Sentiment, Risk)
and Company Profile into a structured consolidated report, with Markdown and PDF export.
"""

from __future__ import annotations

import io
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    HRFlowable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from agents.schemas import SupervisorResearchPackage


def _fmt_num(val: Optional[float], suffix: str = "", decimals: int = 2) -> str:
    if val is None:
        return "N/A"
    return f"{val:,.{decimals}f}{suffix}"


def _fmt_large_num(val: Optional[float], currency: str = "") -> str:
    if val is None:
        return "N/A"
    abs_val = abs(val)
    prefix = f"{currency} " if currency else ""
    if abs_val >= 1e12:
        return f"{prefix}{val / 1e12:.2f}T"
    if abs_val >= 1e9:
        return f"{prefix}{val / 1e9:.2f}B"
    if abs_val >= 1e6:
        return f"{prefix}{val / 1e6:.2f}M"
    return f"{prefix}{val:,.2f}"


def build_consolidated_report(
    package: SupervisorResearchPackage,
    company_profile: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Assembles a complete Module 8 consolidated research report dictionary
    from a validated SupervisorResearchPackage and optional CompanyProfile.
    """
    now_iso = datetime.now(timezone.utc).isoformat()
    profile = company_profile or {}

    # A. Company Overview
    company_overview = {
        "company_name": profile.get("company_name") or package.company_name,
        "ticker": package.ticker,
        "exchange": profile.get("exchange") or package.exchange,
        "currency": profile.get("currency") or package.currency,
        "sector": profile.get("sector") or (package.risk.sector if package.risk else None) or "Not Available",
        "industry": profile.get("industry") or "Not Available",
        "market_cap": profile.get("market_cap") or (package.fundamental.market_cap if package.fundamental else None),
        "website": profile.get("website") or "Not Available",
        "description": profile.get("description") or "Company description not available.",
        "report_generation_date": now_iso,
        "analysis_period": package.period,
        "workflow_status": package.workflow_status,
        "supervisor_summary": package.supervisor_summary,
    }

    # B. Fundamental Analysis
    fund = package.fundamental
    if fund:
        fundamental_section = {
            "available": True,
            "rating": fund.rating,
            "overall_fundamental_score": fund.overall_fundamental_score,
            "financial_currency": fund.financial_currency or fund.currency,
            "ratios": fund.ratios.model_dump(),
            "profitability_assessment": fund.profitability_assessment,
            "debt_stability_assessment": fund.debt_stability_assessment,
            "historical_comparison": fund.historical_comparison.model_dump(),
            "missing_data_fields": list(fund.missing_data_fields),
            "summary_explanation": fund.summary_explanation,
        }
    else:
        fundamental_section = {
            "available": False,
            "summary_explanation": "Fundamental analysis data was unavailable for this research run.",
        }

    # C. Technical Analysis
    tech = package.technical
    if tech:
        technical_section = {
            "available": True,
            "overall_technical_score": tech.overall_technical_score,
            "indicators_summary": tech.indicators_summary.model_dump(),
            "predefined_conditions": list(tech.predefined_conditions),
            "signal_summary": tech.signal_summary,
            "disclaimer": tech.disclaimer,
        }
    else:
        technical_section = {
            "available": False,
            "signal_summary": "Technical analysis data was unavailable for this research run.",
            "disclaimer": "Technical indicators describe historical market conditions and do not guarantee future stock price movements.",
        }

    # D. News and Sentiment Summary
    news = package.news
    if news:
        news_section = {
            "available": True,
            "total_articles_analyzed": news.total_articles_analyzed,
            "overall_sentiment_label": news.overall_sentiment_label,
            "average_sentiment_score": news.average_sentiment_score,
            "sentiment_breakdown": dict(news.sentiment_breakdown),
            "official_announcements_count": news.official_announcements_count,
            "news_reports_count": news.news_reports_count,
            "key_corporate_events": list(news.key_corporate_events),
            "corporate_events_detailed": [e.model_dump() for e in news.corporate_events_detailed],
            "articles": [
                {
                    "title": a.title,
                    "publisher": a.publisher,
                    "source_url": a.source_url,
                    "published_date": a.published_date,
                    "summary": a.summary,
                    "sentiment": a.sentiment,
                    "sentiment_score": a.sentiment_score,
                    "event_category": a.event_category,
                    "source_type": a.source_type,
                    "verification_status": a.verification_status,
                }
                for a in news.articles[:15]
            ],
            "conflicting_reports_flag": news.conflicting_reports_flag,
            "conflicting_notes": news.conflicting_notes,
            "summary_explanation": news.summary_explanation,
        }
    else:
        news_section = {
            "available": False,
            "articles": [],
            "summary_explanation": "News and sentiment analysis was unavailable for this research run.",
        }

    # E. Risk Assessment
    risk = package.risk
    if risk:
        risk_section = {
            "available": True,
            "overall_risk_level": risk.overall_risk_level,
            "risk_score": risk.risk_score,
            "historical_volatility_pct": risk.historical_volatility_pct,
            "daily_volatility_pct": risk.daily_volatility_pct,
            "maximum_drawdown_pct": risk.maximum_drawdown_pct,
            "var_95_daily_pct": risk.var_95_daily_pct,
            "volatility_details": risk.volatility_details.model_dump() if risk.volatility_details else None,
            "drawdown_details": risk.drawdown_details.model_dump() if risk.drawdown_details else None,
            "financial_risks": list(risk.financial_risks),
            "sector_risks": list(risk.sector_risks),
            "scenarios": risk.scenarios.model_dump(),
            "missing_or_outdated_info": list(risk.missing_or_outdated_info),
            "data_limitations": list(risk.data_limitations),
            "summary_explanation": risk.summary_explanation,
            "disclaimer": risk.disclaimer,
        }
    else:
        risk_section = {
            "available": False,
            "summary_explanation": "Risk assessment was unavailable for this research run.",
            "disclaimer": "Risk assessment does not predict future stock prices or provide investment advice.",
        }

    # F. Conflicting Findings
    conflicts = [c.model_dump() for c in package.conflicts]
    if risk and risk.cross_agent_divergence and risk.cross_agent_divergence.conflicts_list:
        existing_descs = {c["description"] for c in conflicts}
        for desc in risk.cross_agent_divergence.conflicts_list:
            if desc not in existing_descs:
                conflicts.append({
                    "source": "risk_divergence",
                    "severity": risk.cross_agent_divergence.severity or "Medium",
                    "description": desc,
                    "agents_involved": ["fundamental", "technical", "news"],
                })

    conflicting_findings = {
        "has_conflicts": len(conflicts) > 0,
        "conflicts": conflicts,
        "summary": (
            f"{len(conflicts)} cross-agent or source divergence(s) identified. Review both positive and negative signals carefully."
            if conflicts
            else "No major conflicting findings were detected across the executed agents."
        ),
    }

    # G. Sources, Timestamps, and Limitations
    sources: List[Dict[str, Any]] = [
        {
            "section": "Company Overview & Market Data",
            "source_name": "Yahoo Finance (yfinance)",
            "source_url": f"https://finance.yahoo.com/quote/{package.ticker}",
            "published_at": now_iso[:10],
            "retrieved_at": now_iso,
        }
    ]
    seen_urls = {f"https://finance.yahoo.com/quote/{package.ticker}"}

    if news:
        for art in news.articles[:15]:
            if art.source_url and art.source_url not in seen_urls:
                seen_urls.add(art.source_url)
                sources.append({
                    "section": "News & Sentiment",
                    "source_name": f"{art.publisher} — {art.title[:70]}",
                    "source_url": art.source_url,
                    "published_at": art.published_date,
                    "retrieved_at": now_iso,
                })

    sources_and_limitations = {
        "data_retrieval_timestamp": now_iso,
        "sources": sources,
        "missing_data": list(package.missing_data),
        "limitations": list(package.limitations),
        "warnings": list(package.warnings),
        "disclaimer": (
            "This report is generated for informational and educational stock research purposes only. "
            "All financial ratios and technical indicators are computed from historical market data. "
            "AI-generated explanations do not constitute financial advice or guaranteed future price predictions."
        ),
    }

    return {
        "title": f"Stock Research Report: {company_overview['company_name']} ({package.ticker})",
        "company_overview": company_overview,
        "fundamental_analysis": fundamental_section,
        "technical_analysis": technical_section,
        "news_sentiment": news_section,
        "risk_assessment": risk_section,
        "conflicting_findings": conflicting_findings,
        "sources_and_limitations": sources_and_limitations,
    }


def render_markdown(report: Dict[str, Any]) -> str:
    """Renders a ConsolidatedResearchReport dictionary into a structured Markdown document."""
    ov = report["company_overview"]
    fund = report["fundamental_analysis"]
    tech = report["technical_analysis"]
    news = report["news_sentiment"]
    risk = report["risk_assessment"]
    conf = report["conflicting_findings"]
    src = report["sources_and_limitations"]

    lines: List[str] = [
        f"# {report['title']}",
        "",
        f"- **Generated At:** {ov['report_generation_date']}",
        f"- **Analysis Period:** {ov['analysis_period']}",
        f"- **Market / Exchange:** {ov['exchange']}",
        f"- **Workflow Status:** {ov['workflow_status']}",
        "",
        "---",
        "",
        "## A. Company Overview",
        "",
        f"- **Company Name:** {ov['company_name']}",
        f"- **Ticker Symbol:** {ov['ticker']}",
        f"- **Exchange:** {ov['exchange']} | **Currency:** {ov['currency']}",
        f"- **Sector:** {ov['sector']} | **Industry:** {ov['industry']}",
        f"- **Market Cap:** {_fmt_large_num(ov.get('market_cap'), ov.get('currency', ''))}",
        f"- **Website:** {ov['website']}",
        "",
        ov["description"],
        "",
        f"> **Supervisor Summary:** {ov['supervisor_summary']}",
        "",
        "## B. Fundamental Analysis",
        "",
    ]

    if fund.get("available"):
        r = fund["ratios"]
        lines.extend([
            f"- **Rating:** {fund['rating']} (Score: {fund['overall_fundamental_score']:.1f}/100)",
            f"- **Summary:** {fund['summary_explanation']}",
            f"- **Profitability:** {fund['profitability_assessment']}",
            f"- **Debt & Stability:** {fund['debt_stability_assessment']}",
            "",
            "| Metric | Value |",
            "| :--- | :--- |",
            f"| P/E Ratio | {_fmt_num(r.get('pe_ratio'))} |",
            f"| Forward P/E | {_fmt_num(r.get('forward_pe'))} |",
            f"| P/B Ratio | {_fmt_num(r.get('pb_ratio'))} |",
            f"| Return on Equity (ROE) | {_fmt_num(r.get('roe'), '%')} |",
            f"| Return on Assets (ROA) | {_fmt_num(r.get('roa'), '%')} |",
            f"| Debt to Equity | {_fmt_num(r.get('debt_to_equity'))} |",
            f"| Current Ratio | {_fmt_num(r.get('current_ratio'))} |",
            f"| Gross Margin | {_fmt_num(r.get('gross_margin'), '%')} |",
            f"| Operating Margin | {_fmt_num(r.get('operating_margin'), '%')} |",
            f"| Net Margin | {_fmt_num(r.get('net_margin'), '%')} |",
            "",
        ])
    else:
        lines.extend([fund.get("summary_explanation", "Not available."), ""])

    lines.extend(["## C. Technical Analysis", ""])
    if tech.get("available"):
        ind = tech["indicators_summary"]
        lines.extend([
            f"- **Technical Score:** {tech['overall_technical_score']:.1f}/100 | **Primary Trend:** {ind['primary_trend']}",
            f"- **Current Price:** {_fmt_num(ind.get('current_price'))} {ov['currency']}",
            f"- **SMA (20 / 50 / 200):** {_fmt_num(ind.get('sma_20'))} / {_fmt_num(ind.get('sma_50'))} / {_fmt_num(ind.get('sma_200'))}",
            f"- **EMA (12 / 26):** {_fmt_num(ind.get('ema_12'))} / {_fmt_num(ind.get('ema_26'))}",
            f"- **RSI-14:** {_fmt_num(ind.get('rsi_14'))} ({ind.get('rsi_condition')})",
            f"- **MACD:** {_fmt_num(ind.get('macd_line'))} | Signal: {_fmt_num(ind.get('macd_signal'))} ({ind.get('macd_condition')})",
            f"- **Annualized Volatility:** {_fmt_num(ind.get('historical_volatility_pct'), '%')}",
            f"- **Signal Summary:** {tech['signal_summary']}",
            "",
            f"*{tech['disclaimer']}*",
            "",
        ])
    else:
        lines.extend([tech.get("signal_summary", "Not available."), ""])

    lines.extend(["## D. News and Sentiment Summary", ""])
    if news.get("available"):
        sb = news.get("sentiment_breakdown", {})
        lines.extend([
            f"- **Overall Sentiment:** {news['overall_sentiment_label']} (Avg Score: {news['average_sentiment_score']:.2f})",
            f"- **Articles Analyzed:** {news['total_articles_analyzed']} (Positive: {sb.get('Positive', sb.get('positive', 0))}, Neutral: {sb.get('Neutral', sb.get('neutral', 0))}, Negative: {sb.get('Negative', sb.get('negative', 0))})",
            f"- **Summary:** {news['summary_explanation']}",
            "",
        ])
        if news.get("articles"):
            lines.append("### Recent Headlines")
            lines.append("")
            for art in news["articles"][:10]:
                lines.append(
                    f"- **[{art['sentiment']}]** [{art['title']}]({art['source_url']}) "
                    f"({art['publisher']}, {art['published_date']})"
                )
            lines.append("")
    else:
        lines.extend([news.get("summary_explanation", "Not available."), ""])

    lines.extend(["## E. Risk Assessment", ""])
    if risk.get("available"):
        lines.extend([
            f"- **Overall Risk Level:** {risk['overall_risk_level']} (Risk Score: {risk['risk_score']:.1f}/100)",
            f"- **Annualized Volatility:** {_fmt_num(risk.get('historical_volatility_pct'), '%')} | **Max Drawdown:** {_fmt_num(risk.get('maximum_drawdown_pct'), '%')}",
            f"- **Summary:** {risk['summary_explanation']}",
            "",
            "**Financial Risks:**",
        ])
        for item in risk.get("financial_risks", []):
            lines.append(f"- {item}")
        lines.append("")
        lines.append("**Sector Risks:**")
        for item in risk.get("sector_risks", []):
            lines.append(f"- {item}")
        sc = risk.get("scenarios", {})
        lines.extend([
            "",
            "**Scenario Analysis:**",
            f"- **Bull Case:** {sc.get('bull_case', 'N/A')}",
            f"- **Base Case:** {sc.get('base_case', 'N/A')}",
            f"- **Bear Case:** {sc.get('bear_case', 'N/A')}",
            "",
            f"*{risk['disclaimer']}*",
            "",
        ])
    else:
        lines.extend([risk.get("summary_explanation", "Not available."), ""])

    lines.extend(["## F. Conflicting Findings", "", conf["summary"], ""])
    for c in conf.get("conflicts", []):
        lines.append(f"- **[{c.get('severity', 'Medium')}]** ({c.get('source', 'agent')}): {c.get('description', '')}")
    lines.append("")

    lines.extend([
        "## G. Sources, Timestamps, and Limitations",
        "",
        f"- **Data Retrieval Timestamp:** {src['data_retrieval_timestamp']}",
        "",
        "### Sources",
        "",
    ])
    for s in src.get("sources", []):
        url = s.get("source_url") or ""
        if url:
            lines.append(f"- **{s['section']}:** [{s['source_name']}]({url}) (Published: {s.get('published_at', 'N/A')})")
        else:
            lines.append(f"- **{s['section']}:** {s['source_name']} (Published: {s.get('published_at', 'N/A')})")
    lines.append("")

    if src.get("missing_data"):
        lines.append("### Missing Data")
        for m in src["missing_data"]:
            lines.append(f"- {m}")
        lines.append("")

    if src.get("limitations"):
        lines.append("### Limitations & Uncertainty")
        for lim in src["limitations"]:
            lines.append(f"- {lim}")
        lines.append("")

    lines.extend(["---", "", f"**Disclaimer:** {src['disclaimer']}", ""])
    return "\n".join(lines)


def render_pdf(report: Dict[str, Any]) -> bytes:
    """Renders a ConsolidatedResearchReport dictionary into a formatted PDF byte stream."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        rightMargin=0.65 * inch,
        leftMargin=0.65 * inch,
        topMargin=0.65 * inch,
        bottomMargin=0.65 * inch,
        title=report.get("title", "Stock Research Report"),
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "ReportTitle",
        parent=styles["Heading1"],
        fontSize=18,
        leading=22,
        textColor=colors.HexColor("#0f172a"),
        spaceAfter=6,
    )
    h2_style = ParagraphStyle(
        "SectionHeader",
        parent=styles["Heading2"],
        fontSize=13,
        leading=16,
        textColor=colors.HexColor("#1d4ed8"),
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "ReportBody",
        parent=styles["BodyText"],
        fontSize=9.5,
        leading=13.5,
        textColor=colors.HexColor("#1e293b"),
        spaceAfter=4,
    )
    muted_style = ParagraphStyle(
        "MutedBody",
        parent=styles["BodyText"],
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor("#475569"),
        spaceAfter=4,
    )

    story: List[Any] = []
    ov = report["company_overview"]
    fund = report["fundamental_analysis"]
    tech = report["technical_analysis"]
    news = report["news_sentiment"]
    risk = report["risk_assessment"]
    conf = report["conflicting_findings"]
    src = report["sources_and_limitations"]

    story.append(Paragraph(escape(report["title"]), title_style))
    story.append(
        Paragraph(
            escape(
                f"Generated: {ov['report_generation_date']} | Period: {ov['analysis_period']} | "
                f"Exchange: {ov['exchange']} | Status: {ov['workflow_status']}"
            ),
            muted_style,
        )
    )
    story.append(HRFlowable(width="100%", thickness=1, color=colors.HexColor("#cbd5e1"), spaceAfter=8))

    # A. Company Overview
    story.append(Paragraph("A. Company Overview", h2_style))
    story.append(
        Paragraph(
            escape(
                f"Company: {ov['company_name']} ({ov['ticker']}) | Sector: {ov['sector']} | "
                f"Industry: {ov['industry']} | Market Cap: {_fmt_large_num(ov.get('market_cap'), ov.get('currency', ''))}"
            ),
            body_style,
        )
    )
    story.append(Paragraph(escape(ov.get("description", "")), body_style))
    story.append(Paragraph(escape(f"Supervisor Summary: {ov.get('supervisor_summary', '')}"), body_style))

    # B. Fundamental Analysis
    story.append(Paragraph("B. Fundamental Analysis", h2_style))
    if fund.get("available"):
        r = fund["ratios"]
        story.append(
            Paragraph(
                escape(f"Rating: {fund['rating']} (Score: {fund['overall_fundamental_score']:.1f}/100)"),
                body_style,
            )
        )
        story.append(Paragraph(escape(fund.get("summary_explanation", "")), body_style))
        table_data = [
            ["Metric", "Value", "Metric", "Value"],
            ["P/E Ratio", _fmt_num(r.get("pe_ratio")), "P/B Ratio", _fmt_num(r.get("pb_ratio"))],
            ["ROE", _fmt_num(r.get("roe"), "%"), "ROA", _fmt_num(r.get("roa"), "%")],
            ["Debt/Equity", _fmt_num(r.get("debt_to_equity")), "Current Ratio", _fmt_num(r.get("current_ratio"))],
            ["Gross Margin", _fmt_num(r.get("gross_margin"), "%"), "Net Margin", _fmt_num(r.get("net_margin"), "%")],
        ]
        t = Table(table_data, colWidths=[1.4 * inch, 1.5 * inch, 1.4 * inch, 1.5 * inch])
        t.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e2e8f0")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                ("PADDING", (0, 0), (-1, -1), 5),
            ])
        )
        story.append(Spacer(1, 4))
        story.append(t)
        story.append(Spacer(1, 6))
    else:
        story.append(Paragraph(escape(fund.get("summary_explanation", "Not available.")), body_style))

    # C. Technical Analysis
    story.append(Paragraph("C. Technical Analysis", h2_style))
    if tech.get("available"):
        ind = tech["indicators_summary"]
        story.append(
            Paragraph(
                escape(
                    f"Score: {tech['overall_technical_score']:.1f}/100 | Trend: {ind['primary_trend']} | "
                    f"Price: {_fmt_num(ind.get('current_price'))} {ov['currency']} | "
                    f"RSI-14: {_fmt_num(ind.get('rsi_14'))} ({ind.get('rsi_condition')}) | "
                    f"MACD: {ind.get('macd_condition')}"
                ),
                body_style,
            )
        )
        story.append(Paragraph(escape(tech.get("signal_summary", "")), body_style))
        story.append(Paragraph(escape(tech.get("disclaimer", "")), muted_style))
    else:
        story.append(Paragraph(escape(tech.get("signal_summary", "Not available.")), body_style))

    # D. News & Sentiment
    story.append(Paragraph("D. News and Sentiment Summary", h2_style))
    if news.get("available"):
        story.append(
            Paragraph(
                escape(
                    f"Overall Sentiment: {news['overall_sentiment_label']} "
                    f"(Avg Score: {news['average_sentiment_score']:.2f}, Articles: {news['total_articles_analyzed']})"
                ),
                body_style,
            )
        )
        story.append(Paragraph(escape(news.get("summary_explanation", "")), body_style))
        for art in news.get("articles", [])[:6]:
            story.append(
                Paragraph(
                    escape(f"• [{art['sentiment']}] {art['title']} ({art['publisher']}, {art['published_date']})"),
                    muted_style,
                )
            )
    else:
        story.append(Paragraph(escape(news.get("summary_explanation", "Not available.")), body_style))

    # E. Risk Assessment
    story.append(Paragraph("E. Risk Assessment", h2_style))
    if risk.get("available"):
        story.append(
            Paragraph(
                escape(
                    f"Risk Level: {risk['overall_risk_level']} (Score: {risk['risk_score']:.1f}/100) | "
                    f"Annualized Volatility: {_fmt_num(risk.get('historical_volatility_pct'), '%')} | "
                    f"Max Drawdown: {_fmt_num(risk.get('maximum_drawdown_pct'), '%')}"
                ),
                body_style,
            )
        )
        story.append(Paragraph(escape(risk.get("summary_explanation", "")), body_style))
        story.append(Paragraph(escape(risk.get("disclaimer", "")), muted_style))
    else:
        story.append(Paragraph(escape(risk.get("summary_explanation", "Not available.")), body_style))

    # F. Conflicting Findings
    story.append(Paragraph("F. Conflicting Findings", h2_style))
    story.append(Paragraph(escape(conf["summary"]), body_style))
    for c in conf.get("conflicts", [])[:6]:
        story.append(
            Paragraph(
                escape(f"• [{c.get('severity', 'Medium')}] {c.get('description', '')}"),
                muted_style,
            )
        )

    # G. Sources & Limitations
    story.append(Paragraph("G. Sources, Timestamps, and Limitations", h2_style))
    story.append(Paragraph(escape(f"Data Retrieval Timestamp: {src['data_retrieval_timestamp']}"), muted_style))
    for s in src.get("sources", [])[:8]:
        story.append(
            Paragraph(
                escape(f"• {s['section']}: {s['source_name']} ({s.get('source_url', '')})"),
                muted_style,
            )
        )
    story.append(Spacer(1, 6))
    story.append(Paragraph(escape(f"Disclaimer: {src['disclaimer']}"), muted_style))

    doc.build(story)
    return buf.getvalue()
