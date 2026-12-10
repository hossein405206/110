(function () {
  'use strict';

  const $ = selector => document.querySelector(selector);
  let token = '';
  let mosques = [];
  let currentMosque = '';

  function escapeHtml(value) {
    return String(value || '').replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function showStatus(message) {
    const status = $('#status');
    if (!status) return;
    status.hidden = false;
    status.textContent = message;
  }

  async function post(payload) {
    if (!window.KanoonApp || !KanoonApp.api) throw new Error('ارتباط با سرور آماده نیست؛ صفحه را تازه‌سازی کن.');
    return KanoonApp.api.post(Object.assign({ token: token }, payload));
  }

  async function load() {
    if (!currentMosque) return;
    const rings = await post({ action: 'listMosqueRings', mosqueId: currentMosque });
    const ringItems = rings.items || [];
    $('#rings').innerHTML = ringItems.map(ring =>
      '<div class="item"><div class="row"><b>' + escapeHtml(ring.name) +
      '</b><button class="btn danger" type="button" data-ring-off="' + escapeHtml(ring.id) +
      '">غیرفعال‌کردن</button></div><p class="muted">' + escapeHtml(ring.description) +
      '</p></div>'
    ).join('') || '<p class="muted">هنوز حلقه‌ای تعریف نشده است.</p>';

    $('#rings').querySelectorAll('[data-ring-off]').forEach(button => {
      button.addEventListener('click', async () => {
        if (!confirm('این حلقه غیرفعال شود؟ ثبت‌نام جدید در آن متوقف خواهد شد.')) return;
        button.disabled = true;
        try {
          await post({
            action: 'setMosqueRingStatus',
            mosqueId: currentMosque,
            id: button.dataset.ringOff,
            active: false
          });
          showStatus('حلقه غیرفعال شد.');
          await safeLoad();
        } catch (error) {
          showStatus(error.message || 'غیرفعال‌کردن حلقه ناموفق بود.');
          button.disabled = false;
        }
      });
    });

    const applications = await post({ action: 'listRingRegistrations', mosqueId: currentMosque });
    const pending = (applications.items || []).filter(item => item.status === 'در انتظار تایید');
    $('#applications').innerHTML = pending.map(item =>
      '<article class="item"><div class="row"><b>' +
      escapeHtml(item.firstName + ' ' + item.lastName) +
      '</b><span class="muted">' + escapeHtml(item.ringName || 'حلقه قدیمی') +
      '</span></div><p class="muted">تلفن: ' + escapeHtml(item.phone) +
      ' · مدرسه: ' + escapeHtml(item.school) + ' · پایه: ' + escapeHtml(item.grade) +
      '<br>نام پدر: ' + escapeHtml(item.fatherName) + ' · تماس: ' +
      escapeHtml(item.fatherPhone) + '<br>نشانی: ' + escapeHtml(item.address) +
      '</p><div class="actions"><button class="btn" type="button" data-approve="' +
      escapeHtml(item.id) + '">تأیید عضویت</button><button class="btn danger" type="button" data-reject="' +
      escapeHtml(item.id) + '">رد درخواست</button></div></article>'
    ).join('') || '<p class="muted">درخواست در انتظار بررسی وجود ندارد.</p>';

    $('#applications').querySelectorAll('[data-approve]').forEach(button => {
      button.addEventListener('click', () => review(button, button.dataset.approve, 'تایید شد'));
    });
    $('#applications').querySelectorAll('[data-reject]').forEach(button => {
      button.addEventListener('click', () => review(button, button.dataset.reject, 'رد شد'));
    });
  }

  async function safeLoad() {
    try {
      await load();
    } catch (error) {
      showStatus(error.message || 'دریافت اطلاعات مسجد ناموفق بود.');
    }
  }

  async function review(button, id, status) {
    const prompt = status === 'تایید شد'
      ? 'عضویت این عضو تأیید شود؟ پس از تأیید، دسترسی‌های حلقه فعال می‌شود.'
      : 'این درخواست رد شود؟';
    if (!confirm(prompt)) return;
    button.disabled = true;
    try {
      await post({ action: 'setRingRegistrationStatus', id: id, status: status });
      showStatus('وضعیت درخواست ثبت شد.');
      await safeLoad();
    } catch (error) {
      showStatus(error.message || 'ثبت وضعیت ناموفق بود.');
      button.disabled = false;
    }
  }

  async function init() {
    try {
      token = sessionStorage.getItem('coach_token') || '';
    } catch (_) {
      token = '';
    }
    if (!token) {
      location.replace('coach.html');
      return;
    }

    try {
      const result = await post({ action: 'listMyManagedMosques' });
      mosques = result.items || [];
      if (!mosques.length) {
        showStatus('برای حساب شما مسئولیت مسجدی ثبت نشده است.');
        return;
      }

      $('#mosqueSelect').innerHTML = mosques.map(mosque =>
        '<option value="' + escapeHtml(mosque.id) + '">' + escapeHtml(mosque.name) + '</option>'
      ).join('');
      currentMosque = mosques[0].id;
      $('#mosqueSelect').addEventListener('change', () => {
        currentMosque = $('#mosqueSelect').value;
        safeLoad();
      });

      $('#saveRing').addEventListener('click', async event => {
        const button = event.currentTarget;
        const name = $('#ringName').value.trim();
        if (!name) {
          showStatus('نام حلقه را وارد کن.');
          $('#ringName').focus();
          return;
        }
        button.disabled = true;
        try {
          await post({
            action: 'saveMosqueRing',
            mosqueId: currentMosque,
            name: name,
            description: $('#ringDescription').value
          });
          $('#ringName').value = '';
          $('#ringDescription').value = '';
          showStatus('حلقه ثبت شد.');
          await safeLoad();
        } catch (error) {
          showStatus(error.message || 'ذخیره حلقه ناموفق بود.');
        } finally {
          button.disabled = false;
        }
      });

      $('#refresh').addEventListener('click', safeLoad);
      await safeLoad();
    } catch (error) {
      showStatus(error.message || 'دریافت اطلاعات ناموفق بود.');
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
