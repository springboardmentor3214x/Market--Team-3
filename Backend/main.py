"""
Main FastAPI Application
Integrates:
- Module 1: User Registration, JWT Login, Preferences, Watchlist, Research History
- Module 2: Stock Search, OHLCV Data Collection, Financials & Validation
"""
from fastapi import BackgroundTasks, FastAPI, Depends, HTTPException, Query, Response, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import Optional, List, Dict, Any
from datetime import datetime, timezone
import json
import re
import time
import models, database, schemas, auth, market_service, report_generator
from agents import agent_orchestrator
from providers.yfinance_provider import COMMON_STOCKS

# Create all PostgreSQL tables automatically on startup
models.Base.metadata.create_all(bind=database.engine)

app = FastAPI(
    title="AI-Powered Multi-Agent Stock Research Analyst API",
    description="Module 1 (Auth & Workspace) + Module 2 (Stock Search & Market Data Collection)"
)

@app.on_event("startup")
def seed_default_users():
    """Ensures primary user and demo accounts are pre-seeded on startup/redeploy."""
    db = database.SessionLocal()
    try:
        # Pre-seed user account
        user_email = "ennichirag065@gmail.com"
        u = db.query(models.User).filter(func.lower(models.User.email) == user_email).first()
        if not u:
            u = models.User(
                email=user_email,
                password_hash=auth.hash_password("password123")
            )
            db.add(u)
            db.commit()
            db.refresh(u)
            db.add(models.UserPreference(user_id=u.user_id, preferred_market="NSE", analysis_period="6mo"))
            db.add(models.Watchlist(user_id=u.user_id, ticker_symbol="INFY.NS", company_name="Infosys Limited", exchange="NSE"))
            db.add(models.Watchlist(user_id=u.user_id, ticker_symbol="RELIANCE.NS", company_name="Reliance Industries", exchange="NSE"))
            db.commit()

        # Pre-seed demo account
        demo_email = "demo@marketai.com"
        d = db.query(models.User).filter(func.lower(models.User.email) == demo_email).first()
        if not d:
            d = models.User(
                email=demo_email,
                password_hash=auth.hash_password("password123")
            )
            db.add(d)
            db.commit()
            db.refresh(d)
            db.add(models.UserPreference(user_id=d.user_id, preferred_market="NSE", analysis_period="6mo"))
            db.commit()

        # Pre-seed company catalog in stocks table if missing
        existing_tickers = {row[0] for row in db.query(models.Stock.ticker).all()}
        new_stocks = []
        for item in COMMON_STOCKS:
            if item["ticker"] not in existing_tickers:
                new_stocks.append(
                    models.Stock(
                        ticker=item["ticker"],
                        company_name=item["name"],
                        exchange=item["exchange"],
                        currency=item["currency"],
                    )
                )
        if new_stocks:
            db.add_all(new_stocks)
            db.commit()
    except Exception as e:
        print("[Startup Seed] Warning:", e)
    finally:
        db.close()

# Enable CORS so React Frontend (localhost, Vercel, or custom domain) can talk to FastAPI
cors_origins_env = database.os.getenv("CORS_ORIGINS", "")
allowed_origins = [
    "http://localhost:3000",
    "http://localhost:5173",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]
if cors_origins_env:
    allowed_origins.extend([origin.strip() for origin in cors_origins_env.split(",") if origin.strip()])

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_origin_regex=r"^https?://.*$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class CleanPathMiddleware:
    """Normalize double slashes (e.g. //api/...) from frontend URLs to /api/..."""
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] in ("http", "websocket"):
            scope["path"] = re.sub(r"/+", "/", scope["path"])
            if "raw_path" in scope:
                scope["raw_path"] = re.sub(rb"/+", b"/", scope["raw_path"])
        await self.app(scope, receive, send)

app.add_middleware(CleanPathMiddleware)

# ROOT WELCOME ROUTE (app banne ke baad yahan aayega)
@app.get("/")
def home():
    return {
        "status": "online",
        "message": "Multi-Agent Stock Research API is running! Visit /docs for API UI."
    }


@app.get("/api/health", tags=["System"])
def health_check():
    """Verifies API and database connectivity plus persistence mode."""
    db_status = database.get_database_status()
    return {
        "status": "ok" if db_status.get("connected") else "degraded",
        "database": db_status,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }

# ==========================================
# MODULE 1: AUTHENTICATION & WORKSPACE APIS
# ==========================================

@app.post("/api/auth/register", status_code=status.HTTP_201_CREATED, tags=["Module 1: Auth"])
def register_user(user_data: schemas.UserRegisterSchema, db: Session = Depends(database.get_db)):
    clean_email = user_data.email.strip().lower()
    existing = db.query(models.User).filter(func.lower(models.User.email) == clean_email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email is already registered.")

    new_user = models.User(
        email=clean_email,
        password_hash=auth.hash_password(user_data.password)
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    # Create default preferences for the new user
    default_pref = models.UserPreference(user_id=new_user.user_id)
    db.add(default_pref)
    db.commit()

    return {"message": "Registration successful", "user_id": new_user.user_id, "email": new_user.email}

@app.post("/api/auth/login", tags=["Module 1: Auth"])
def login_user(user_data: schemas.UserLoginSchema, db: Session = Depends(database.get_db)):
    clean_email = user_data.email.strip().lower()
    user = db.query(models.User).filter(func.lower(models.User.email) == clean_email).first()
    if not user or not auth.verify_password(user_data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    jwt_token = auth.create_access_token(data={"sub": user.email, "user_id": user.user_id})
    return {
        "access_token": jwt_token,
        "token_type": "bearer",
        "user_id": user.user_id,
        "email": user.email
    }

@app.post("/api/auth/reset-password", tags=["Module 1: Auth"])
def reset_password(data: schemas.PasswordResetSchema, db: Session = Depends(database.get_db)):
    clean_email = data.email.strip().lower()
    user = db.query(models.User).filter(func.lower(models.User.email) == clean_email).first()
    if not user:
        raise HTTPException(status_code=404, detail="No registered account found with this email.")
    if len(data.new_password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")
    user.password_hash = auth.hash_password(data.new_password)
    db.commit()
    return {"message": "Password reset successfully. You can now log in with your new password."}

@app.get("/api/user/workspace", tags=["Module 1: Workspace"])
def get_user_workspace(
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db)
):
    """Returns logged-in user's preferences, saved watchlist, and past research history."""
    prefs = db.query(models.UserPreference).filter_by(user_id=current_user.user_id).first()
    watchlist = db.query(models.Watchlist).filter_by(user_id=current_user.user_id).all()
    history = (
        db.query(models.ResearchHistory)
        .filter_by(user_id=current_user.user_id)
        .order_by(models.ResearchHistory.retrieved_at.desc())
        .all()
    )
    return {
        "user": {"user_id": current_user.user_id, "email": current_user.email},
        "preferences": prefs,
        "watchlist": watchlist,
        "research_history": history
    }

@app.put("/api/user/preferences", tags=["Module 1: Workspace"])
def update_preferences(
    pref_data: schemas.PreferenceUpdateSchema,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db)
):
    pref = db.query(models.UserPreference).filter_by(user_id=current_user.user_id).first()
    if not pref:
        pref = models.UserPreference(user_id=current_user.user_id)
        db.add(pref)
    pref.preferred_market = pref_data.preferred_market.upper()
    pref.analysis_period = pref_data.analysis_period
    db.commit()
    return {"message": "Preferences updated", "preferred_market": pref.preferred_market, "analysis_period": pref.analysis_period}

@app.post("/api/user/watchlist", tags=["Module 1: Workspace"])
def add_to_watchlist(
    item: schemas.WatchlistCreateSchema,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db)
):
    new_stock = models.Watchlist(
        user_id=current_user.user_id,
        ticker_symbol=item.ticker_symbol.upper(),
        company_name=item.company_name,
        exchange=item.exchange.upper()
    )
    db.add(new_stock)
    db.commit()
    return {"message": f"{item.company_name} added to watchlist.", "id": new_stock.id}

@app.delete("/api/user/watchlist", tags=["Module 1: Workspace"])
def remove_from_watchlist_query(
    ticker: Optional[str] = Query(None),
    id: Optional[int] = Query(None),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db)
):
    entry = None
    if id is not None:
        entry = db.query(models.Watchlist).filter(
            models.Watchlist.id == id,
            models.Watchlist.user_id == current_user.user_id
        ).first()
    if not entry and ticker:
        ticker_upper = ticker.strip().upper()
        base_ticker = ticker_upper.split(".")[0]
        entry = db.query(models.Watchlist).filter(
            models.Watchlist.user_id == current_user.user_id,
            (models.Watchlist.ticker_symbol == ticker_upper) | (models.Watchlist.ticker_symbol.like(f"{base_ticker}%"))
        ).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Watchlist item not found.")
    company = entry.company_name
    db.delete(entry)
    db.commit()
    return {"message": f"{company} removed from watchlist."}

@app.delete("/api/user/watchlist/{identifier:path}", tags=["Module 1: Workspace"])
def remove_from_watchlist_any(
    identifier: str,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db)
):
    # Strip any leading route path prefixes (e.g. 'ticker/', 'by-ticker/')
    target = identifier.strip()
    if target.startswith("ticker/"):
        target = target[len("ticker/"):]
    elif target.startswith("by-ticker/"):
        target = target[len("by-ticker/"):]

    entry = None
    # Check if target is an integer ID
    if target.isdigit():
        entry = db.query(models.Watchlist).filter(
            models.Watchlist.id == int(target),
            models.Watchlist.user_id == current_user.user_id
        ).first()

    # If not found by ID, look up by ticker symbol
    if not entry:
        ticker_upper = target.upper()
        base_ticker = ticker_upper.split(".")[0]
        entry = db.query(models.Watchlist).filter(
            models.Watchlist.user_id == current_user.user_id,
            (models.Watchlist.ticker_symbol == ticker_upper) | (models.Watchlist.ticker_symbol.like(f"{base_ticker}%"))
        ).first()

    if not entry:
        raise HTTPException(status_code=404, detail="Watchlist item not found.")
    company = entry.company_name
    db.delete(entry)
    db.commit()
    return {"message": f"{company} removed from watchlist."}

# ==========================================
# MODULE 2: STOCK SEARCH & MARKET DATA APIS
# ==========================================

@app.get("/api/stocks/search", tags=["Module 2: Market Data"])
def autocomplete_stock_search(
    q: str = Query("", description="Search term for company name or ticker"),
    market: str = Query("NSE", description="Target market: NSE, BSE, NYSE, NASDAQ"),
):
    """
    Requirement 3: Search input with autocomplete suggestions.
    Supports NSE, BSE, NYSE, and NASDAQ stocks.
    """
    return market_service.search_stocks(query=q, market=market)


@app.get("/api/stocks/{ticker}/profile", tags=["Module 2: Market Data"])
def get_stock_profile(
    ticker: str,
    market: str = Query("NSE", description="Market context: NSE, BSE, NYSE, NASDAQ"),
):
    """
    Requirement 6: Company Profile.
    Returns sector, industry, market cap, website, exchange, currency, and business description.
    """
    return market_service.get_company_profile(query=ticker, market=market)


@app.get("/api/stocks/{ticker}/history", tags=["Module 2: Market Data"])
def get_stock_history(
    ticker: str,
    period: str = Query("6mo", description="Historical period: 1mo, 3mo, 6mo, 1y, 5y"),
    market: str = Query("NSE", description="Market context: NSE, BSE, NYSE, NASDAQ"),
):
    """
    Requirement 4 & 5: Historical stock price retrieval and OHLCV data.
    Returns validated Open, High, Low, Close, Adj Close, and Volume.
    """
    return market_service.get_historical_ohlcv_data(query=ticker, period=period, market=market)


@app.get("/api/stocks/{ticker}/financials", tags=["Module 2: Market Data"])
def get_stock_financials(
    ticker: str,
    frequency: str = Query("annual", description="Statement frequency: annual or quarterly"),
    market: str = Query("NSE", description="Market context: NSE, BSE, NYSE, NASDAQ"),
):
    """
    Requirement 7: Financial Statements.
    Returns Income Statement, Balance Sheet, and Cash Flow (annual & quarterly).
    """
    return market_service.get_financial_statements(query=ticker, frequency=frequency, market=market)


@app.get("/api/stocks/{ticker}/validate", tags=["Module 2: Market Data"])
def validate_stock_dataset(
    ticker: str,
    period: str = Query("6mo", description="Period to audit: 1mo, 3mo, 6mo, 1y, 5y"),
    market: str = Query("NSE", description="Market context: NSE, BSE, NYSE, NASDAQ"),
):
    """
    Requirement 8: Data Validation.
    Executes Pandas & NumPy checks (duplicates, nulls, price boundary logic, volume bounds).
    """
    history_data = market_service.get_historical_ohlcv_data(query=ticker, period=period, market=market)
    return {
        "ticker": ticker,
        "period": period,
        "validation_report": history_data["validation_summary"],
        "records_audited": len(history_data["records"]),
    }


@app.get("/api/market/search", tags=["Module 2: Market Data"])
def search_and_collect_stock_data(
    query: str = Query(..., description="Company Name or Ticker (e.g., Infosys, INFY, Reliance, AAPL)"),
    market: str = Query("NSE", description="Market: NSE, BSE, NYSE, NASDAQ"),
    period: str = Query("6mo", description="Period: 1mo, 3mo, 6mo, 1y, 5y"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db)
):
    """
    Unified Pipeline:
    Searches the stock, validates OHLCV & Financials (Module 2),
    persists records, and automatically logs the search in the user's Research History (Module 1).
    """
    stock_data = market_service.fetch_and_persist_stock_data(
        query=query,
        market=market,
        period=period,
        user_id=current_user.user_id,
        db=db,
    )

    # Save search automatically to User's Research History
    meta = stock_data["source_metadata"]
    history_entry = models.ResearchHistory(
        user_id=current_user.user_id,
        company_name=meta["company_name"],
        ticker_symbol=meta["ticker"],
        exchange=meta["exchange"],
        data_source=meta["data_source"]
    )
    db.add(history_entry)
    db.commit()

    return stock_data


# =============================================================================
# MODULE 3: SPECIALIZED FINANCIAL ANALYSIS AI AGENTS APIS
# =============================================================================

@app.get("/api/agents/fundamental", tags=["Module 3: AI Agents"])
def get_fundamental_analysis(
    ticker: str = Query(..., description="Stock ticker symbol (e.g. INFY.NS, AAPL)"),
    market: str = Query("NSE", description="Market context: NSE, BSE, NYSE, NASDAQ"),
):
    """
    Module 3 - Agent 1: Fundamental Analysis Agent.
    Evaluates revenue, earnings, profitability, debt/solvency ratios, and historical growth.
    """
    try:
        return agent_orchestrator.run_fundamental(ticker=ticker, exchange=market)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Fundamental analysis failed: {str(e)}")


@app.get("/api/agents/technical", tags=["Module 4: Technical Analysis Agent"])
def get_technical_analysis(
    ticker: str = Query(..., description="Stock ticker symbol (e.g. INFY.NS, AAPL)"),
    market: str = Query("NSE", description="Market context: NSE, BSE, NYSE, NASDAQ"),
    period: str = Query("6mo", description="Historical period: 1mo, 3mo, 6mo, 1y, 5y"),
):
    """
    Module 4 - Technical Analysis Agent:
    Computes SMA (5, 20, 50, 200), EMA (12, 26), RSI-14, MACD (12, 26, 9), and historical volatility.
    Identifies predefined technical conditions and generates explanatory narratives.
    """
    try:
        return agent_orchestrator.run_technical(ticker=ticker, exchange=market, period=period)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Technical analysis failed: {str(e)}")


@app.get("/api/agents/technical/{ticker}", tags=["Module 4: Technical Analysis Agent"])
def get_technical_analysis_by_path(
    ticker: str,
    market: str = Query("NSE", description="Market context: NSE, BSE, NYSE, NASDAQ"),
    period: str = Query("6mo", description="Historical period: 1mo, 3mo, 6mo, 1y, 5y"),
):
    """
    Module 4 - Technical Analysis Agent (Path URL alias).
    """
    try:
        return agent_orchestrator.run_technical(ticker=ticker, exchange=market, period=period)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Technical analysis failed: {str(e)}")


@app.get("/api/agents/news", tags=["Module 5: News & Sentiment Analysis Agent"])
def get_news_and_sentiment_analysis(
    ticker: str = Query(..., description="Stock ticker symbol (e.g. INFY.NS, AAPL)"),
    market: str = Query("NSE", description="Market context: NSE, BSE, NYSE, NASDAQ"),
    sentiment: Optional[str] = Query(None, description="Optional filter by sentiment: Positive, Negative, Neutral"),
    source_type: Optional[str] = Query(None, description="Optional filter: official_announcement or news_report"),
):
    """
    Module 5: News and Sentiment Analysis Agent.
    Retrieves real financial news, official company announcements, classifies contextual sentiment,
    identifies key corporate events, and highlights conflicting or unverified reports.
    """
    try:
        output = agent_orchestrator.run_news(ticker=ticker, exchange=market)
        if sentiment:
            output.articles = [a for a in output.articles if a.sentiment.lower() == sentiment.lower()]
        if source_type:
            output.articles = [a for a in output.articles if a.source_type.lower() == source_type.lower()]
        return output
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"News analysis failed: {str(e)}")


@app.get("/api/agents/risk", tags=["Module 3: AI Agents"])
def get_risk_analysis(
    ticker: str = Query(..., description="Stock ticker symbol (e.g. INFY.NS, AAPL)"),
    market: str = Query("NSE", description="Market context: NSE, BSE, NYSE, NASDAQ"),
    period: str = Query("6mo", description="Historical period: 1mo, 3mo, 6mo, 1y, 5y"),
):
    """
    Module 3 - Agent 4: Risk Analysis Agent.
    Calculates historical volatility, maximum drawdown, financial balance sheet risks, and scenario projections.
    """
    try:
        return agent_orchestrator.run_risk(ticker=ticker, exchange=market, period=period)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Risk analysis failed: {str(e)}")


@app.get("/api/agents/all", tags=["Module 3: AI Agents"])
def get_full_multi_agent_analysis(
    ticker: str = Query(..., description="Stock ticker symbol (e.g. INFY.NS, AAPL)"),
    market: str = Query("NSE", description="Market context: NSE, BSE, NYSE, NASDAQ"),
    period: str = Query("6mo", description="Historical period: 1mo, 3mo, 6mo, 1y, 5y"),
):
    """
    Module 3 - Full Multi-Agent Suite:
    Executes Fundamental, Technical, News, and Risk agents concurrently and synthesizes cross-agent divergences.
    """
    try:
        return agent_orchestrator.run_all(ticker=ticker, exchange=market, period=period)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Multi-agent analysis failed: {str(e)}")


@app.get("/api/agents/supervisor", tags=["Module 7: Supervisor Agent"])
def get_supervisor_multi_agent_research(
    ticker: str = Query("", description="Stock ticker symbol (e.g. INFY.NS, AAPL)"),
    market: str = Query("NSE", description="Market context: NSE, BSE, NYSE, NASDAQ"),
    period: str = Query("6mo", description="Historical period: 1mo, 3mo, 6mo, 1y, 5y"),
    query: Optional[str] = Query(None, description="Optional natural-language stock research query"),
    agents: Optional[str] = Query(None, description="Optional comma-separated agents: fundamental,technical,news,risk"),
    max_retries: int = Query(2, ge=0, le=3, description="Maximum bounded retries per failed agent"),
):
    """
    Module 7 - Supervisor Agent & LangGraph Multi-Agent Orchestration:
    Plans, coordinates, validates, retries, and packages outputs from all 4 specialized agents
    with conflict detection and explicit limitation reporting for Module 8 report generation.
    """
    try:
        requested_agents = [a.strip() for a in agents.split(",") if a.strip()] if agents else None
        return agent_orchestrator.run_supervisor(
            ticker=ticker,
            exchange=market,
            period=period,
            query=query,
            requested_agents=requested_agents,
            max_retries=max_retries,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Supervisor orchestration failed: {str(e)}")


# =============================================================================
# MODULE 8 & 9: RESEARCH REPORT GENERATION, TASK STATUS & HISTORY APIS
# =============================================================================

def _execute_research_task_bg(task_id: int) -> None:
    """Background worker that runs Supervisor + Report Generator and persists results."""
    db = database.SessionLocal()
    start_ts = time.perf_counter()
    try:
        task = db.query(models.ResearchTask).filter(models.ResearchTask.id == task_id).first()
        if not task:
            return

        task.status = "In Progress"
        db.commit()

        package = agent_orchestrator.run_supervisor(
            ticker=task.ticker,
            exchange=task.exchange,
            period=task.period,
            query=task.query,
            max_retries=2,
        )

        if package.workflow_status == "failed" and not package.ready_for_report:
            raise ValueError(package.supervisor_summary or "Supervisor workflow failed.")

        profile_dict: Optional[Dict[str, Any]] = None
        try:
            profile_dict = market_service.get_company_profile(
                query=package.ticker,
                market=package.exchange,
            )
        except Exception:
            profile_dict = None

        report_dict = report_generator.build_consolidated_report(package, profile_dict)
        markdown_text = report_generator.render_markdown(report_dict)

        # Persist individual agent results
        agent_payloads = {
            "fundamental": (package.fundamental, getattr(package.fundamental, "overall_fundamental_score", None), getattr(package.fundamental, "summary_explanation", None)),
            "technical": (package.technical, getattr(package.technical, "overall_technical_score", None), getattr(package.technical, "signal_summary", None)),
            "news": (package.news, getattr(package.news, "average_sentiment_score", None), getattr(package.news, "summary_explanation", None)),
            "risk": (package.risk, getattr(package.risk, "risk_score", None), getattr(package.risk, "summary_explanation", None)),
        }
        for agent_name, (agent_obj, score, summary) in agent_payloads.items():
            exec_rec = package.agent_execution.get(agent_name)
            db.add(models.AgentResult(
                task_id=task.id,
                agent_name=agent_name,
                status=exec_rec.status if exec_rec else ("completed" if agent_obj else "skipped"),
                score=float(score) if score is not None else None,
                summary=summary,
                payload_json=agent_obj.model_dump_json() if agent_obj else None,
            ))

        # Persist source documents
        for src in report_dict.get("sources_and_limitations", {}).get("sources", []):
            db.add(models.SourceDocument(
                task_id=task.id,
                section=src.get("section", "General"),
                source_name=src.get("source_name", "Unknown"),
                source_url=src.get("source_url"),
                published_at=src.get("published_at"),
            ))

        # Persist consolidated report
        report_row = models.ResearchReport(
            task_id=task.id,
            user_id=task.user_id,
            ticker=package.ticker,
            company_name=package.company_name,
            exchange=package.exchange,
            period=package.period,
            report_json=json.dumps(report_dict, default=str),
            markdown_content=markdown_text,
        )
        db.add(report_row)

        # Update task completion metadata
        task.ticker = package.ticker
        task.company_name = package.company_name
        task.status = "Completed"
        task.duration_seconds = round(time.perf_counter() - start_ts, 2)
        task.completed_at = datetime.now(timezone.utc)
        db.commit()
    except Exception as exc:
        db.rollback()
        task = db.query(models.ResearchTask).filter(models.ResearchTask.id == task_id).first()
        if task:
            task.status = "Failed"
            task.error_message = str(exc)
            task.duration_seconds = round(time.perf_counter() - start_ts, 2)
            task.completed_at = datetime.now(timezone.utc)
            db.commit()
    finally:
        db.close()


@app.post("/api/research/tasks", status_code=status.HTTP_202_ACCEPTED, tags=["Module 8 & 9: Research Reports"])
def create_research_task(
    payload: schemas.ResearchTaskCreateSchema,
    background_tasks: BackgroundTasks,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    """Creates a user-scoped research task and runs the Supervisor + Report pipeline in the background."""
    clean_ticker = payload.ticker.strip().upper()
    if not clean_ticker:
        raise HTTPException(status_code=400, detail="Ticker symbol is required.")

    task = models.ResearchTask(
        user_id=current_user.user_id,
        ticker=clean_ticker,
        exchange=payload.market.strip().upper() or "NSE",
        period=payload.period.strip() or "6mo",
        query=payload.query,
        status="Pending",
    )
    db.add(task)
    db.commit()
    db.refresh(task)

    background_tasks.add_task(_execute_research_task_bg, task.id)
    return {
        "task_id": task.id,
        "status": task.status,
        "ticker": task.ticker,
        "exchange": task.exchange,
        "period": task.period,
        "created_at": task.created_at.isoformat() if task.created_at else None,
    }


@app.get("/api/research/tasks/{task_id}", tags=["Module 8 & 9: Research Reports"])
def get_research_task_status(
    task_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    """Returns live status of a user's research task and report_id once completed."""
    task = db.query(models.ResearchTask).filter(
        models.ResearchTask.id == task_id,
        models.ResearchTask.user_id == current_user.user_id,
    ).first()
    if not task:
        raise HTTPException(status_code=404, detail="Research task not found.")

    return {
        "task_id": task.id,
        "ticker": task.ticker,
        "company_name": task.company_name,
        "exchange": task.exchange,
        "period": task.period,
        "status": task.status,
        "error_message": task.error_message,
        "duration_seconds": task.duration_seconds,
        "report_id": task.report.id if task.report else None,
        "created_at": task.created_at.isoformat() if task.created_at else None,
        "completed_at": task.completed_at.isoformat() if task.completed_at else None,
    }


@app.get("/api/research/history", tags=["Module 8 & 9: Research Reports"])
def list_user_research_reports(
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    """Lists all research tasks and generated reports belonging to the authenticated user."""
    tasks = (
        db.query(models.ResearchTask)
        .filter(models.ResearchTask.user_id == current_user.user_id)
        .order_by(models.ResearchTask.created_at.desc())
        .all()
    )
    return [
        {
            "task_id": t.id,
            "report_id": t.report.id if t.report else None,
            "ticker": t.ticker,
            "company_name": t.company_name or t.ticker,
            "exchange": t.exchange,
            "period": t.period,
            "status": t.status,
            "error_message": t.error_message,
            "duration_seconds": t.duration_seconds,
            "created_at": t.created_at.isoformat() if t.created_at else None,
            "completed_at": t.completed_at.isoformat() if t.completed_at else None,
        }
        for t in tasks
    ]


@app.get("/api/research/reports/{report_id}", tags=["Module 8 & 9: Research Reports"])
def get_research_report(
    report_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    """Retrieves a full consolidated research report owned by the authenticated user."""
    report = db.query(models.ResearchReport).filter(
        models.ResearchReport.id == report_id,
        models.ResearchReport.user_id == current_user.user_id,
    ).first()
    if not report:
        raise HTTPException(status_code=404, detail="Research report not found.")

    return {
        "report_id": report.id,
        "task_id": report.task_id,
        "ticker": report.ticker,
        "company_name": report.company_name,
        "exchange": report.exchange,
        "period": report.period,
        "created_at": report.created_at.isoformat() if report.created_at else None,
        "report": json.loads(report.report_json),
        "markdown_content": report.markdown_content,
    }


@app.get("/api/research/reports/{report_id}/download", tags=["Module 8 & 9: Research Reports"])
def download_research_report(
    report_id: int,
    format: str = Query("pdf", pattern="^(pdf|markdown|md)$"),
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    """Downloads a user-owned research report in PDF or Markdown format."""
    report = db.query(models.ResearchReport).filter(
        models.ResearchReport.id == report_id,
        models.ResearchReport.user_id == current_user.user_id,
    ).first()
    if not report:
        raise HTTPException(status_code=404, detail="Research report not found.")

    safe_ticker = re.sub(r"[^A-Za-z0-9._-]", "_", report.ticker)
    if format in ("markdown", "md"):
        return Response(
            content=report.markdown_content.encode("utf-8"),
            media_type="text/markdown; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{safe_ticker}_research_report.md"'},
        )

    report_dict = json.loads(report.report_json)
    pdf_bytes = report_generator.render_pdf(report_dict)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_ticker}_research_report.pdf"'},
    )
