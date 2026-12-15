import os
import logging
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, declarative_base
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger("stock_research.database")

_raw_db_url = os.getenv("DATABASE_URL", "").strip()
if not _raw_db_url:
    DATABASE_URL = "sqlite:///./stock_research_db.sqlite"
    if os.getenv("RENDER") or os.getenv("ENVIRONMENT") == "production":
        logger.warning(
            "[Database] DATABASE_URL is not set in production/Render! "
            "Falling back to ephemeral SQLite (data will be lost on restart/redeploy). "
            "Attach a PostgreSQL database and set DATABASE_URL."
        )
else:
    # SQLAlchemy 2.0 requires 'postgresql://' rather than 'postgres://'
    if _raw_db_url.startswith("postgres://"):
        DATABASE_URL = _raw_db_url.replace("postgres://", "postgresql://", 1)
    else:
        DATABASE_URL = _raw_db_url

is_sqlite = DATABASE_URL.startswith("sqlite")
connect_args = {"check_same_thread": False} if is_sqlite else {}
engine_kwargs = {"connect_args": connect_args}
if not is_sqlite:
    # Prevent stale-connection errors after idle periods on managed Postgres
    engine_kwargs["pool_pre_ping"] = True
    engine_kwargs["pool_recycle"] = 300

engine = create_engine(DATABASE_URL, **engine_kwargs)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_database_status() -> dict:
    """Checks DB connectivity and returns non-sensitive storage backend metadata."""
    backend = "sqlite" if is_sqlite else "postgresql"
    persistent = not (is_sqlite and bool(os.getenv("RENDER") or os.getenv("ENVIRONMENT") == "production"))
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {
            "connected": True,
            "backend": backend,
            "persistent": persistent,
        }
    except Exception as exc:
        return {
            "connected": False,
            "backend": backend,
            "persistent": False,
            "error": str(exc),
        }