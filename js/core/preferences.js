/* HalqehYar preferences helper — v6.29.0
 * Compatible facade around the existing preference key; no migration is performed.
 */
(function (global) {
  'use strict';
  const KEY = 'halqeyar.preferences.v1';
  function read() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; }
    catch (_) { return {}; }
  }
  function write(patch) {
    const next = Object.assign({}, read(), patch || {});
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (_) {}
    return next;
  }
  global.HalqehPreferencesModule = Object.freeze({ read, write });
})(window);
