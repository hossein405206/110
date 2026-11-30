/* HalqehYar storage facade — v6.29.0
 * Local storage is for non-sensitive preferences/cache only, not auth or server records.
 */
(function (global) {
  'use strict';
  const PREFIX = 'halqeyar.local.v1.';
  const adapter = {
    get(key, fallback) {
      try {
        const value = localStorage.getItem(PREFIX + key);
        return value === null ? fallback : JSON.parse(value);
      } catch (_) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); return true; }
      catch (_) { return false; }
    },
    remove(key) {
      try { localStorage.removeItem(PREFIX + key); return true; }
      catch (_) { return false; }
    }
  };
  global.HalqehLocalStorage = Object.freeze(adapter);
})(window);
