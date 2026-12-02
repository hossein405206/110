/* HalqehYar API client foundation — v6.37.0
 * Shared transport layer. Existing legacy Api in main.js remains active until migration.
 */
(function (global) {
  'use strict';
  const DEFAULT_ENDPOINT = 'https://script.google.com/macros/s/AKfycbwcH_YVGTYJF7d5M5Vk7PMRGMWZ4NJIV4_e9pAhNW8N7NWODNH_Qah-arwJfrF4vQmh5Cg/exec';
  const endpoint = () => (global.HalqehConfig && global.HalqehConfig.apiUrl) || DEFAULT_ENDPOINT;
  async function parseResponse(response) {
    const raw = await response.text();
    let data;
    try { data = JSON.parse(raw); } catch (_) { throw new Error('پاسخ سرور قابل‌خواندن نیست'); }
    if (!response.ok) throw new Error(data && data.error || ('خطای سرور: ' + response.status));
    if (data && data.ok === false) throw new Error(data.error || 'درخواست ناموفق بود');
    return data;
  }
  async function request(url, options) {
    let response;
    try { response = await fetch(url, options); }
    catch (_) { throw new Error('ارتباط با سرور برقرار نشد؛ اتصال اینترنت را بررسی کنید.'); }
    return parseResponse(response);
  }
  function queryUrl(params) {
    const url = new URL(endpoint());
    Object.entries(params || {}).forEach(([key, value]) => {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    });
    return url.toString();
  }
  const client = Object.freeze({
    get(params) { return request(queryUrl(params), { method: 'GET' }); },
    post(payload) {
      return request(endpoint(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload || {})
      });
    },
    getEndpoint() { return endpoint(); }
  });
  global.HalqehApiClient = client;
})(window);
