import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import LoginPage from "./components/Login/LoginPage";
import Workspace from "./components/Workspace/Workspace";
import {
  fetchWorkspace,
  savePreferences,
  addStockToWatchlist,
  removeStockFromWatchlist,
  searchStockData,
  fetchStockHistory,
  fetchMultiAgentAnalysis,
  isTokenValid,
  verifyActiveSession,
} from "./api";
import "./App.css";

function App() {
  // --- Auth State ---
  const rawStoredToken = localStorage.getItem("jwt_token") || "";
  const hasValidStoredToken = isTokenValid(rawStoredToken);
  if (rawStoredToken && !hasValidStoredToken) {
    localStorage.removeItem("jwt_token");
    localStorage.removeItem("user_email");
  }
  const alreadyLoggedIn = hasValidStoredToken;
  const [token, setToken] = useState(hasValidStoredToken ? rawStoredToken : "");
  const [userEmail, setUserEmail] = useState(hasValidStoredToken ? localStorage.getItem("user_email") || "" : "");
  const [sessionMessage, setSessionMessage] = useState(
    rawStoredToken && !hasValidStoredToken ? "Session expired. Please log in again." : ""
  );

  // --- Cinematic Crossfade Transition State ---
  const [showLogin, setShowLogin] = useState(!alreadyLoggedIn);
  const [showWorkspace, setShowWorkspace] = useState(alreadyLoggedIn);
  const [transitionPhase, setTransitionPhase] = useState("idle"); // idle | fading | done

  // --- Workspace State ---
  const [market, setMarket] = useState("NSE");
  const [period, setPeriod] = useState("6mo");
  const [watchlist, setWatchlist] = useState([]);
  const [history, setHistory] = useState([]);

  // --- Market Data State ---
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [chartLoading, setChartLoading] = useState(false);
  const [stockResult, setStockResult] = useState(null);
  const [searchError, setSearchError] = useState("");
  const [activeStatement, setActiveStatement] = useState("income_statement");
  const historyCacheRef = useRef({});
  const masterHistoryRef = useRef({});

  // --- Module 3: Specialized AI Agent State ---
  const [agentAnalysis, setAgentAnalysis] = useState(null);
  const [agentLoading, setAgentLoading] = useState(false);

  // --- In-App Non-Blocking Toast Notification ---
  const [toast, setToast] = useState(null);

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 3200);
  };

  // Initialize Lenis Smooth Inertial Scrolling
  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.25,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 1.05,
      touchMultiplier: 1.8,
    });
    window.lenis = lenis;

    function raf(time) {
      lenis.raf(time);
      requestAnimationFrame(raf);
    }
    const rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
      delete window.lenis;
    };
  }, []);

  // Load workspace data
  const loadUserWorkspace = async (initPreferences = false) => {
    try {
      const data = await fetchWorkspace();
      if (initPreferences && data.preferences) {
        setMarket(data.preferences.preferred_market || "NSE");
        setPeriod(data.preferences.analysis_period || "6mo");
      }
      setWatchlist(data.watchlist || []);
      setHistory(data.research_history || []);
    } catch (err) {
      handleLogout();
    }
  };

  useEffect(() => {
    if (token) {
      window.location.hash = "#/workspace";
      loadUserWorkspace(true);
    } else {
      window.location.hash = "#/login";
    }
  }, [token]);

  // Global Session Guard: handle 401 expiry, cross-tab logout, and browser back/forward navigation
  useEffect(() => {
    const onSessionExpired = (event) => {
      const msg = event?.detail || "Session expired. Please log in again.";
      handleLogout(msg);
    };

    const onStorageChange = (event) => {
      if (event.key === "jwt_token" && !event.newValue) {
        handleLogout("Session expired or logged out. Please log in again.");
      }
    };

    const onNavigationCheck = () => {
      const currentToken = localStorage.getItem("jwt_token");
      if (!isTokenValid(currentToken) && window.location.hash !== "#/login") {
        handleLogout("Session expired. Please log in again.");
      }
    };

    window.addEventListener("auth:session-expired", onSessionExpired);
    window.addEventListener("storage", onStorageChange);
    window.addEventListener("popstate", onNavigationCheck);
    window.addEventListener("hashchange", onNavigationCheck);

    return () => {
      window.removeEventListener("auth:session-expired", onSessionExpired);
      window.removeEventListener("storage", onStorageChange);
      window.removeEventListener("popstate", onNavigationCheck);
      window.removeEventListener("hashchange", onNavigationCheck);
    };
  }, []);

  // --- Cinematic Crossfade Login → Workspace ---
  const handleLoginSuccess = (jwtToken, loggedInEmail, loggedInUserId) => {
    localStorage.setItem("jwt_token", jwtToken);
    localStorage.setItem("user_email", loggedInEmail);
    setSessionMessage("");
    setUserEmail(loggedInEmail);
    setToken(jwtToken);

    // Reset scroll to top immediately
    if (window.lenis) window.lenis.scrollTo(0, { immediate: true });
    else window.scrollTo(0, 0);

    // Phase 1: Start fade-out of login, fade-in workspace overlay
    setTransitionPhase("fading");
    setShowWorkspace(true);

    // Phase 2: After crossfade completes, remove login from DOM entirely
    setTimeout(() => {
      setShowLogin(false);
      setTransitionPhase("done");
      // Ensure scroll is at top of workspace
      if (window.lenis) window.lenis.scrollTo(0, { immediate: true });
      else window.scrollTo(0, 0);
      // Final cleanup
      setTimeout(() => setTransitionPhase("idle"), 100);
    }, 900);
  };

  const handleLogout = (expiredMessage = "") => {
    localStorage.removeItem("jwt_token");
    localStorage.removeItem("user_email");
    setToken("");
    setUserEmail("");
    setStockResult(null);
    setAgentAnalysis(null);
    setTransitionPhase("idle");
    setShowLogin(true);
    setShowWorkspace(false);
    window.location.hash = "#/login";
    if (typeof expiredMessage === "string" && expiredMessage) {
      setSessionMessage(expiredMessage);
      showToast(expiredMessage, "error");
    } else {
      setSessionMessage("");
    }
    if (window.lenis) window.lenis.scrollTo(0, { immediate: true });
    else window.scrollTo(0, 0);
  };

  const handlePreferenceSave = async () => {
    try {
      await savePreferences(market, period);
      showToast(`Preferences saved: Market (${market}), Period (${period})`);
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleRunAgentAnalysis = async (tickerOverride = null, marketOverride = null, periodOverride = null) => {
    const t = tickerOverride || stockResult?.source_metadata?.ticker || searchQuery;
    const m = marketOverride || stockResult?.source_metadata?.exchange || market;
    const p = periodOverride || period;
    if (!t) return;

    setAgentLoading(true);
    try {
      const data = await fetchMultiAgentAnalysis(t, m, p);
      setAgentAnalysis(data);
    } catch (err) {
      console.error("Multi-Agent analysis error:", err);
    } finally {
      setAgentLoading(false);
    }
  };

  const handleStockSearch = async (e, customQuery = null, customMarket = null, customPeriod = null) => {
    if (e) e.preventDefault();
    const q = customQuery || searchQuery;
    const m = customMarket || market;
    const p = customPeriod || period;
    if (!q.trim()) return;

    if (customPeriod) {
      setPeriod(customPeriod);
    }
    if (customMarket) {
      setMarket(customMarket);
    }

    setLoading(true);
    setSearchError("");
    try {
      const result = await searchStockData(q, m, p);
      setStockResult(result);
      if (result?.source_metadata?.ticker && result?.ohlcv_data) {
        historyCacheRef.current[`${result.source_metadata.ticker}-${p}`] = result.ohlcv_data;
        masterHistoryRef.current[result.source_metadata.ticker] = result.ohlcv_data;
      }
      loadUserWorkspace(false);

      // Trigger Multi-Agent Research Swarm concurrently
      const resolvedTicker = result.source_metadata?.ticker || q;
      const resolvedMarket = result.source_metadata?.exchange || m;
      handleRunAgentAnalysis(resolvedTicker, resolvedMarket, p);
    } catch (err) {
      setSearchError(err.message);
      setStockResult(null);
      setAgentAnalysis(null);
    } finally {
      setLoading(false);
    }
  };

  const handleAddToWatchlist = async () => {
    if (!stockResult) return;
    try {
      const meta = stockResult.source_metadata;
      await addStockToWatchlist(meta.ticker, meta.company_name, meta.exchange);
      loadUserWorkspace(false);
      showToast(`${meta.company_name} added to your watchlist!`);
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const handleRemoveFromWatchlist = async (id, ticker) => {
    const target = id || ticker;
    // Optimistic UI update: instantly remove from state
    setWatchlist((prev) =>
      prev.filter((item) => {
        if (id && item.id === id) return false;
        if (
          ticker &&
          (item.ticker_symbol?.toUpperCase() === ticker?.toUpperCase() ||
            item.ticker_symbol?.split(".")[0]?.toUpperCase() ===
              ticker?.split(".")[0]?.toUpperCase())
        )
          return false;
        return true;
      })
    );

    try {
      await removeStockFromWatchlist(target);
      loadUserWorkspace(false);
      showToast(`Removed from your watchlist.`);
    } catch (err) {
      loadUserWorkspace(false); // revert on error
      showToast(err.message, "error");
    }
  };

  const handleFastPeriodChange = async (newPeriod) => {
    setPeriod(newPeriod);
    if (!stockResult?.source_metadata?.ticker) return;

    const ticker = stockResult.source_metadata.ticker;
    const exchange = stockResult.source_metadata.exchange || market;
    const cacheKey = `${ticker}-${newPeriod}`;

    // 1. Instant switch if already cached (zero delay)
    if (historyCacheRef.current[cacheKey]) {
      setStockResult((prev) => ({
        ...prev,
        ohlcv_data: historyCacheRef.current[cacheKey],
      }));
      return;
    }

    // 2. Instant client-side slice from master dataset so graph updates in 0ms!
    const masterData = masterHistoryRef.current[ticker] || stockResult.ohlcv_data;
    if (masterData && masterData.length > 0) {
      if (!masterHistoryRef.current[ticker] || masterData.length > masterHistoryRef.current[ticker].length) {
        masterHistoryRef.current[ticker] = masterData;
      }
      const sliceCountMap = { "1mo": 22, "3mo": 65, "6mo": 130, "1y": 252, "5y": 1260 };
      const sliceCount = sliceCountMap[newPeriod];
      if (sliceCount && sliceCount < masterData.length) {
        const sliced = masterData.slice(-sliceCount);
        setStockResult((prev) => ({
          ...prev,
          ohlcv_data: sliced,
        }));
      }
    }

    // 3. Background fetch for exact exchange resolution
    setChartLoading(true);
    try {
      const historyData = await fetchStockHistory(ticker, newPeriod, exchange);
      if (historyData && historyData.records && historyData.records.length > 0) {
        historyCacheRef.current[cacheKey] = historyData.records;
        if (historyData.records.length > (masterHistoryRef.current[ticker]?.length || 0)) {
          masterHistoryRef.current[ticker] = historyData.records;
        }
        setStockResult((prev) => ({
          ...prev,
          ohlcv_data: historyData.records,
          validation_summary: historyData.validation_summary || prev.validation_summary,
        }));
      }
    } catch (err) {
      console.warn("Background history fetch failed, using local slice fallback:", err);
    } finally {
      setChartLoading(false);
    }
  };

  // ==========================================
  // CINEMATIC CROSSFADE — zero jump, zero glitch
  // Login overlays fixed & fades/blurs out while Workspace reveals smoothly
  // ==========================================
  return (
    <div className="app-crossfade-container">
      {/* ===== LOGIN LAYER (crossfades out on success) ===== */}
      <AnimatePresence>
        {showLogin && (
          <motion.div
            className={`app-crossfade-layer app-crossfade-login ${
              transitionPhase === "fading" ? "is-fading" : ""
            }`}
            initial={{ opacity: 1, scale: 1 }}
            animate={{
              opacity: transitionPhase === "fading" ? 0 : 1,
              scale: transitionPhase === "fading" ? 1.03 : 1,
              filter: transitionPhase === "fading" ? "blur(10px)" : "blur(0px)",
            }}
            exit={{ opacity: 0, scale: 1.04, filter: "blur(12px)" }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          >
            <LoginPage onLoginSuccess={handleLoginSuccess} sessionMessage={sessionMessage} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ===== WORKSPACE LAYER (reveals smoothly at top) ===== */}
      <AnimatePresence>
        {showWorkspace && (
          <motion.div
            className="app-crossfade-layer app-crossfade-workspace"
            initial={{ opacity: transitionPhase === "fading" ? 0 : 1 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
          >
            <Workspace
              userEmail={userEmail}
              onLogout={() => handleLogout("")}
              onVerifySession={verifyActiveSession}
              market={market}
              setMarket={setMarket}
              period={period}
              setPeriod={setPeriod}
              onPreferenceSave={handlePreferenceSave}
              watchlist={watchlist}
              history={history}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              onStockSearch={handleStockSearch}
              loading={loading}
              stockResult={stockResult}
              searchError={searchError}
              onAddToWatchlist={handleAddToWatchlist}
              onRemoveFromWatchlist={handleRemoveFromWatchlist}
              chartLoading={chartLoading}
              onFastPeriodChange={handleFastPeriodChange}
              activeStatement={activeStatement}
              setActiveStatement={setActiveStatement}
              agentAnalysis={agentAnalysis}
              agentLoading={agentLoading}
              onRunAgentAnalysis={handleRunAgentAnalysis}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Non-Blocking In-App Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            className={`ws-app-toast ${toast.type || "success"}`}
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.22 }}
          >
            <span className="ws-toast-dot" />
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default App;
