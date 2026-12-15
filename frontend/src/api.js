/**
 * API Service Layer (Connects React Frontend to FastAPI Backend)
 * Automatically attaches JWT Bearer token for protected endpoints.
 */
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

export const notifySessionExpired = (message = "Session expired. Please log in again.") => {
  localStorage.removeItem("jwt_token");
  localStorage.removeItem("user_email");
  window.dispatchEvent(new CustomEvent("auth:session-expired", { detail: message }));
};

export const isTokenValid = (token) => {
  if (!token || typeof token !== "string") return false;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(base64));
    if (!payload.exp) return true;
    return payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
};

export const verifyActiveSession = () => {
  const token = localStorage.getItem("jwt_token");
  if (!isTokenValid(token)) {
    notifySessionExpired("Session expired. Please log in again.");
    return false;
  }
  return true;
};

const handleAuthStatus = (res) => {
  if (res.status === 401) {
    notifySessionExpired("Session expired. Please log in again.");
  }
};

const getAuthHeaders = () => {
  const token = localStorage.getItem("jwt_token");
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

// ==========================================
// MODULE 1: AUTH & WORKSPACE APIS
// ==========================================

export const registerUser = async (email, password) => {
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Registration failed");
    return data;
  } catch (err) {
    if (err.message && err.message.includes("Failed to fetch")) {
      throw new Error(
        `Unable to connect to backend (${API_BASE_URL}). Please ensure the server is online.`
      );
    }
    throw err;
  }
};

export const loginUser = async (email, password) => {
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Invalid credentials");
    return data;
  } catch (err) {
    if (err.message && err.message.includes("Failed to fetch")) {
      throw new Error(
        `Unable to connect to backend (${API_BASE_URL}). Please ensure the server is online.`
      );
    }
    throw err;
  }
};

export const resetPassword = async (email, new_password) => {
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, new_password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Password reset failed");
    return data;
  } catch (err) {
    if (err.message && err.message.includes("Failed to fetch")) {
      throw new Error(
        `Unable to connect to backend (${API_BASE_URL}). Please ensure the server is online.`
      );
    }
    throw err;
  }
};

export const fetchWorkspace = async () => {
  const res = await fetch(`${API_BASE_URL}/api/user/workspace`, {
    headers: getAuthHeaders(),
  });
  handleAuthStatus(res);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Failed to load workspace");
  return data;
};

export const savePreferences = async (preferred_market, analysis_period) => {
  const res = await fetch(`${API_BASE_URL}/api/user/preferences`, {
    method: "PUT",
    headers: getAuthHeaders(),
    body: JSON.stringify({ preferred_market, analysis_period }),
  });
  handleAuthStatus(res);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Failed to update preferences");
  return data;
};

export const addStockToWatchlist = async (ticker_symbol, company_name, exchange) => {
  const res = await fetch(`${API_BASE_URL}/api/user/watchlist`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ ticker_symbol, company_name, exchange }),
  });
  handleAuthStatus(res);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Failed to add to watchlist");
  return data;
};

export const removeStockFromWatchlist = async (idOrTicker) => {
  const isId = typeof idOrTicker === "number" || /^\d+$/.test(idOrTicker);
  const endpoint = isId
    ? `${API_BASE_URL}/api/user/watchlist/${idOrTicker}`
    : `${API_BASE_URL}/api/user/watchlist/ticker/${encodeURIComponent(idOrTicker)}`;
  const res = await fetch(endpoint, {
    method: "DELETE",
    headers: getAuthHeaders(),
  });
  handleAuthStatus(res);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Failed to remove from watchlist");
  return data;
};

// ==========================================
// MODULE 2: STOCK SEARCH & MARKET DATA APIS
// ==========================================

export const searchStocksAutocomplete = async (query, market = "NSE") => {
  const params = new URLSearchParams({ q: query, market });
  const res = await fetch(`${API_BASE_URL}/api/stocks/search?${params.toString()}`);
  if (!res.ok) return [];
  return res.json();
};

export const fetchStockProfile = async (ticker, market = "NSE") => {
  const params = new URLSearchParams({ market });
  const res = await fetch(`${API_BASE_URL}/api/stocks/${encodeURIComponent(ticker)}/profile?${params.toString()}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Failed to fetch company profile");
  return data;
};

export const fetchStockHistory = async (ticker, period = "6mo", market = "NSE") => {
  const params = new URLSearchParams({ period, market });
  const res = await fetch(`${API_BASE_URL}/api/stocks/${encodeURIComponent(ticker)}/history?${params.toString()}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Failed to fetch price history");
  return data;
};

export const fetchStockFinancials = async (ticker, frequency = "annual", market = "NSE") => {
  const params = new URLSearchParams({ frequency, market });
  const res = await fetch(`${API_BASE_URL}/api/stocks/${encodeURIComponent(ticker)}/financials?${params.toString()}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Failed to fetch financial statements");
  return data;
};

export const fetchStockValidation = async (ticker, period = "6mo", market = "NSE") => {
  const params = new URLSearchParams({ period, market });
  const res = await fetch(`${API_BASE_URL}/api/stocks/${encodeURIComponent(ticker)}/validate?${params.toString()}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Failed to fetch validation summary");
  return data;
};

export const searchStockData = async (query, market, period) => {
  const params = new URLSearchParams({ query, market, period });
  const res = await fetch(`${API_BASE_URL}/api/market/search?${params.toString()}`, {
    headers: getAuthHeaders(),
  });
  handleAuthStatus(res);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Stock not found");
  return data;
};

// ==========================================
// MODULE 3: SPECIALIZED AI AGENTS APIS
// ==========================================

export const fetchMultiAgentAnalysis = async (ticker, market = "NSE", period = "6mo") => {
  const params = new URLSearchParams({ ticker, market, period });
  const res = await fetch(`${API_BASE_URL}/api/agents/all?${params.toString()}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Failed to run multi-agent analysis");
  return data;
};

export const fetchFundamentalAnalysis = async (ticker, market = "NSE") => {
  const params = new URLSearchParams({ ticker, market });
  const res = await fetch(`${API_BASE_URL}/api/agents/fundamental?${params.toString()}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Fundamental analysis failed");
  return data;
};

export const fetchTechnicalAnalysis = async (ticker, market = "NSE", period = "6mo") => {
  const params = new URLSearchParams({ ticker, market, period });
  const res = await fetch(`${API_BASE_URL}/api/agents/technical?${params.toString()}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Technical analysis failed");
  return data;
};

export const fetchNewsAnalysis = async (ticker, market = "NSE", filters = {}) => {
  const params = new URLSearchParams({ ticker, market });
  if (filters.sentiment) params.append("sentiment", filters.sentiment);
  if (filters.source_type) params.append("source_type", filters.source_type);
  const res = await fetch(`${API_BASE_URL}/api/agents/news?${params.toString()}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "News analysis failed");
  return data;
};

export const fetchRiskAnalysis = async (ticker, market = "NSE", period = "6mo") => {
  const params = new URLSearchParams({ ticker, market, period });
  const res = await fetch(`${API_BASE_URL}/api/agents/risk?${params.toString()}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Risk analysis failed");
  return data;
};

// ==========================================
// MODULE 8 & 9: RESEARCH TASKS & REPORTS APIS
// ==========================================

export const fetchSupervisorAnalysis = async (ticker, market = "NSE", period = "6mo") => {
  const params = new URLSearchParams({ ticker, market, period });
  const res = await fetch(`${API_BASE_URL}/api/agents/supervisor?${params.toString()}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Supervisor analysis failed");
  return data;
};

export const startResearchTask = async (ticker, market = "NSE", period = "6mo", query = null) => {
  const res = await fetch(`${API_BASE_URL}/api/research/tasks`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ ticker, market, period, query }),
  });
  handleAuthStatus(res);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.detail || "Failed to start research task");
    err.status = res.status;
    throw err;
  }
  return data;
};

export const getResearchTaskStatus = async (taskId) => {
  const res = await fetch(`${API_BASE_URL}/api/research/tasks/${taskId}`, {
    headers: getAuthHeaders(),
  });
  handleAuthStatus(res);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || "Failed to fetch research task status");
  return data;
};

export const fetchResearchReportsHistory = async () => {
  const res = await fetch(`${API_BASE_URL}/api/research/history`, {
    headers: getAuthHeaders(),
  });
  handleAuthStatus(res);
  if (res.status === 404) {
    return [];
  }
  const data = await res.json().catch(() => []);
  if (!res.ok) throw new Error(data.detail || "Failed to load research report history");
  return data;
};

export const fetchResearchReportById = async (reportId) => {
  const res = await fetch(`${API_BASE_URL}/api/research/reports/${reportId}`, {
    headers: getAuthHeaders(),
  });
  handleAuthStatus(res);
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || "Failed to load research report");
  return data;
};

export const downloadResearchReport = async (reportId, format = "pdf", ticker = "stock") => {
  const token = localStorage.getItem("jwt_token");
  const res = await fetch(
    `${API_BASE_URL}/api/research/reports/${reportId}/download?format=${encodeURIComponent(format)}`,
    {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }
  );
  handleAuthStatus(res);
  if (!res.ok) {
    let detail = "Failed to download report";
    try {
      const err = await res.json();
      detail = err.detail || detail;
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(detail);
  }
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const ext = format === "markdown" || format === "md" ? "md" : "pdf";
  const a = document.createElement("a");
  a.href = url;
  a.download = `${ticker}_research_report.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
};
