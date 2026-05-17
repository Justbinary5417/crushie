T/**
 * ════════════════════════════════════════════════════════════════
 *  JustBinary – api.js
 *  JWT + Full Backend API Connector
 *  Spring Boot backend at https://bestbinary-production.up.railway.app
 * ════════════════════════════════════════════════════════════════
 */

// ──────────────────────────────────────────
// 1. CONFIGURATION
// ──────────────────────────────────────────
const BASE_URL = 'https://bestbinary-production.up.railway.app';

// ──────────────────────────────────────────
// 2. TOKEN MANAGER
// ──────────────────────────────────────────
const TokenManager = {
  KEY:      'jb_token',
  USER_KEY: 'jb_user',

  save(token, user) {
    localStorage.setItem(this.KEY, token);
    if (user) localStorage.setItem(this.USER_KEY, JSON.stringify(user));
  },

  get() {
    return localStorage.getItem(this.KEY);
  },

  getUser() {
    try {
      return JSON.parse(localStorage.getItem(this.USER_KEY)) || null;
    } catch { return null; }
  },

  clear() {
    localStorage.removeItem(this.KEY);
    localStorage.removeItem(this.USER_KEY);
  },

  isLoggedIn() {
    const token = this.get();
    if (!token) return false;
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return true;
      const payload = JSON.parse(atob(parts[1]));
      if (!payload.exp) return true;
      return payload.exp * 1000 > Date.now();
    } catch {
      return true;
    }
  },

  expiresIn() {
    try {
      const payload = JSON.parse(atob(this.get().split('.')[1]));
      return (payload.exp * 1000) - Date.now();
    } catch { return 0; }
  }
};

// ──────────────────────────────────────────
// 3. CORE HTTP HELPER
// ──────────────────────────────────────────
async function apiRequest(method, path, body = null, requiresAuth = true) {
  const headers = { 'Content-Type': 'application/json' };

  if (requiresAuth) {
    const token = TokenManager.get();
    if (!token) { redirectToLogin(); throw new Error('No auth token'); }
    headers['Authorization'] = `Bearer ${token}`;
  }

  const options = { method, headers };
  if (body && method !== 'GET') options.body = JSON.stringify(body);

  try {
    const res = await fetch(`${BASE_URL}${path}`, options);

    if (res.status === 401) {
      TokenManager.clear();
      redirectToLogin();
      throw new Error('Session expired. Please log in again.');
    }

    const text = await res.text();
    let data;
    try { data = text ? JSON.parse(text) : {}; }
    catch { data = { message: text }; }

    if (!res.ok) {
      throw new ApiError(
        data.message || data.error || `Request failed (${res.status})`,
        res.status,
        data
      );
    }

    return data;

  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(err.message || 'Network error — check your connection', 0);
  }
}

class ApiError extends Error {
  constructor(message, status, data = {}) {
    super(message);
    this.name   = 'ApiError';
    this.status = status;
    this.data   = data;
  }
}

function redirectToLogin() {
  const page = window.location.pathname;
  if (!page.includes('login') && !page.includes('register') && !page.includes('index')) {
    window.location.href = 'login.html';
  }
}

const GET    = (path, auth = true)       => apiRequest('GET',    path, null, auth);
const POST   = (path, body, auth = true) => apiRequest('POST',   path, body, auth);
const PUT    = (path, body, auth = true) => apiRequest('PUT',    path, body, auth);
const DELETE = (path, auth = true)       => apiRequest('DELETE', path, null, auth);


// ════════════════════════════════════════════════════════════════
// 4. AUTH API  →  /api/auth/*
// ════════════════════════════════════════════════════════════════
const AuthAPI = {

  async register(fullName, email, password, phone) {
    const data = await POST('/api/auth/register', {
      fullName, email, password, phone
    }, false);
    if (data.token) TokenManager.save(data.token, data.user);
    return data;
  },

  async login(email, password) {
    const data = await POST('/api/auth/login', { email, password }, false);
    if (data.token) TokenManager.save(data.token, data.user);
    return data;
  },

  async me() {
    return GET('/api/auth/me');
  },

  async updateProfile(data) {
    return PUT('/api/auth/profile', data);
  },

  async changePassword(currentPassword, newPassword) {
    return POST('/api/auth/change-password', { currentPassword, newPassword });
  },

  logout() {
    TokenManager.clear();
    window.location.href = 'login.html';
  },

  isLoggedIn: () => TokenManager.isLoggedIn(),
  getUser:    () => TokenManager.getUser()
};


// ════════════════════════════════════════════════════════════════
// 5. TRADE API  →  /api/trades/*
// ════════════════════════════════════════════════════════════════
const TradeAPI = {

  async place(params) {
    return POST('/api/trades/place', {
      accountType: params.accountType || 'DEMO',
      marketTab:   params.marketTab,
      tradeType:   params.tradeType,
      volIndex:    params.volIndex,
      tickType:    params.tickType || 'ONE_SECOND',
      stake:       params.stake,
      duration:    params.duration || 1
    });
  },

  async getById(tradeId) {
    return GET(`/api/trades/${tradeId}`);
  },

  async getHistory(page = 0, size = 20, accountType = 'DEMO') {
    return GET(`/api/trades/history?page=${page}&size=${size}&accountType=${accountType}`);
  },

  async getOpen() {
    return GET('/api/trades/open');
  },

  async getStats(accountType = 'DEMO') {
    return GET(`/api/trades/stats?accountType=${accountType}`);
  }
};


// ════════════════════════════════════════════════════════════════
// 6. AUTO TRADING API  →  /api/auto-trading/*
// ════════════════════════════════════════════════════════════════
const AutoTradingAPI = {

  async start(params) {
    return POST('/api/auto-trading/start', {
      accountType:  params.accountType  || 'DEMO',
      marketTab:    params.marketTab,
      tradeType:    params.tradeType,
      volIndex:     params.volIndex,
      tickType:     params.tickType     || 'ONE_SECOND',
      stake:        params.stake,
      maxTrades:    params.maxTrades    || 50,
      takeProfit:   params.takeProfit   || 200,
      stopLoss:     params.stopLoss     || 100,
      tradeMode:    params.tradeMode    || 'FIXED',
      multiplier:   params.multiplier   || 2,
      delaySeconds: params.delaySeconds || 2,
      duration:     params.duration     || 1
    });
  },

  async stop() {
    return POST('/api/auto-trading/stop', {});
  },

  async getStatus() {
    return GET('/api/auto-trading/status');
  },

  async getHistory(page = 0, size = 10) {
    return GET(`/api/auto-trading/history?page=${page}&size=${size}`);
  }
};


// ════════════════════════════════════════════════════════════════
// 7. WALLET API  →  /api/wallet/* + /api/pesapal/*
// ════════════════════════════════════════════════════════════════
const WalletAPI = {

  // ✅ FIXED: correctly reads realBalance and demoBalance
  // Safety fallback handles old backend that returned just "balance"
  async getBalance() {
    const data = await GET('/api/wallet/balance');
    if (typeof data.realBalance === 'undefined') {
      data.realBalance = data.balance || 0.0;
    }
    if (typeof data.demoBalance === 'undefined') {
      data.demoBalance = 10000.0;
    }
    return data;
  },

  async deposit(amount, currency = 'USD', phone = null, method = 'MPESA') {
    const kesAmount = currency === 'USD' ? amount * 130 : amount;
    return POST('/api/pesapal/deposit', {
      amount:      kesAmount,
      currency:    'KES',
      phone:       phone,
      description: 'JustBinary Deposit'
    });
  },

  async withdraw(amount, currency = 'USD', phone = null, accountNumber = null) {
    return POST('/api/wallet/withdraw', { amount, currency, phone, accountNumber });
  },

  async getTransactions(page = 0, size = 20, type = 'ALL') {
    return GET(`/api/wallet/transactions?page=${page}&size=${size}&type=${type}`);
  },

  // ✅ FIXED: calls new backend demo reset endpoint
  async resetDemo() {
    return POST('/api/wallet/demo/reset', {});
  },

  async checkDepositStatus(transactionId) {
    return GET(`/api/pesapal/status/${transactionId}`);
  }
};


// ════════════════════════════════════════════════════════════════
// 8. ENUM HELPERS
// ════════════════════════════════════════════════════════════════
const Enums = {

  marketTab: {
    'eo': 'EVEN_ODD',
    'ou': 'OVER_UNDER',
    'md': 'MATCHES_DIFFERS'
  },

  tradeType: {
    'even':    'EVEN',
    'odd':     'ODD',
    'over':    'OVER',
    'under':   'UNDER',
    'matches': 'MATCHES',
    'differs': 'DIFFERS'
  },

  volIndex(vol, tf) {
    const suffix = tf === '1s' ? '_1S' : '';
    return `VOL_${vol}${suffix}`;
  },

  tickType: {
    '1s': 'ONE_SECOND',
    '':   'STANDARD'
  },

  tradeMode: {
    'fixed':      'FIXED',
    'martingale': 'MARTINGALE',
    'reverse':    'REVERSE_MARTINGALE'
  },

  accountType: {
    'demo': 'DEMO',
    'real': 'REAL'
  }
};


// ════════════════════════════════════════════════════════════════
// 9. PAGE GUARD
// ════════════════════════════════════════════════════════════════
const AuthGuard = {

  require() {
    if (!TokenManager.isLoggedIn()) {
      window.location.href = 'login.html';
      return false;
    }
    return true;
  },

  guestOnly() {
    if (TokenManager.isLoggedIn()) {
      window.location.href = 'trade.html';
      return false;
    }
    return true;
  }
};


// ════════════════════════════════════════════════════════════════
// 10. LIVE BALANCE SYNC
// ════════════════════════════════════════════════════════════════
const BalanceSync = {
  _timer:    null,
  _onUpdate: null,

  start(onUpdate, intervalMs = 30000) {
    this._onUpdate = onUpdate;
    this._fetch();
    this._timer = setInterval(() => this._fetch(), intervalMs);
  },

  // ✅ FIXED: passes (real, demo, fullData) — real first, demo second
  async _fetch() {
    try {
      const data = await WalletAPI.getBalance();
      if (this._onUpdate) {
        this._onUpdate(
          data.realBalance || 0.0,
          data.demoBalance || 10000.0,
          data
        );
      }
    } catch (e) {}
  },

  stop() {
    clearInterval(this._timer);
    this._timer = null;
  }
};


// ════════════════════════════════════════════════════════════════
// 11. AUTO TRADE BRIDGE
// ════════════════════════════════════════════════════════════════
const AutoTradeBridge = {

  async startBackendSession(cfg, onUpdate, onStop) {
    const payload = {
      accountType:  Enums.accountType[cfg.account],
      marketTab:    Enums.marketTab[cfg.market],
      tradeType:    Enums.tradeType[cfg.tradeType],
      volIndex:     Enums.volIndex(cfg.vol, cfg.tf),
      tickType:     Enums.tickType[cfg.tf],
      stake:        cfg.stake,
      maxTrades:    cfg.maxTrades,
      takeProfit:   cfg.takeProfit,
      stopLoss:     cfg.stopLoss,
      tradeMode:    Enums.tradeMode[cfg.strategy],
      multiplier:   cfg.multiplier,
      delaySeconds: cfg.delay,
      duration:     cfg.duration || 1
    };

    await AutoTradingAPI.start(payload);

    const pollTimer = setInterval(async () => {
      try {
        const status = await AutoTradingAPI.getStatus();
        if (onUpdate) onUpdate(status);
        if (!status.running) {
          clearInterval(pollTimer);
          if (onStop) onStop(status);
        }
      } catch (e) {
        clearInterval(pollTimer);
        if (onStop) onStop({ error: e.message });
      }
    }, 2000);

    return pollTimer;
  },

  async placeTrade(cfg) {
    return TradeAPI.place({
      accountType: Enums.accountType[cfg.account],
      marketTab:   Enums.marketTab[cfg.market],
      tradeType:   Enums.tradeType[cfg.tradeType],
      volIndex:    Enums.volIndex(cfg.vol, cfg.tf),
      tickType:    Enums.tickType[cfg.tf],
      stake:       cfg.stake,
      duration:    cfg.duration || 1
    });
  }
};


// ════════════════════════════════════════════════════════════════
// EXPORTS
// ════════════════════════════════════════════════════════════════
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    TokenManager, AuthAPI, TradeAPI, AutoTradingAPI,
    WalletAPI, Enums, AuthGuard, BalanceSync, AutoTradeBridge,
    ApiError
  };
}