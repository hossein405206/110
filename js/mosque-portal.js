(function () {
  'use strict';

  const $ = selector => document.querySelector(selector);

  function member() {
    return window.KanoonApp && KanoonApp.session && KanoonApp.session.getMember();
  }

  function escapeHtml(value) {
    return String(value || '').replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function showMessage(message) {
    const status = $('#portalStatus');
    status.textContent = message;
    status.classList.remove('hidden');
  }

  function showApprovedState(portal) {
    const ringName = escapeHtml(portal.ringName || 'حلقه انتخاب‌شده');
    $('#applicationText').textContent = 'عضویت شما تأیید شده است؛ حساب شما به این حلقه متصل است.';
    $('#featuresCard').classList.remove('locked');
    $('#featuresCard').classList.add('coming-soon');
    $('#featuresCard').setAttribute('aria-disabled', 'true');
    $('#featuresCard h2').textContent = 'امکانات تکمیلی در حال آماده‌سازی';
    $('#featuresCard p').textContent = 'عضویت شما فعال است؛ اما بخش‌های برنامه‌ها، فعالیت‌ها، اطلاعیه‌ها و ارتباط با مربیان هنوز در حال توسعه‌اند و فعلاً قابل استفاده نیستند.';
    $('#featuresCard').querySelectorAll('.ring span').forEach(span => {
      span.textContent = 'به‌زودی';
    });
    $('#ringList').innerHTML = '<div class="status">عضویت در حلقهٔ ' + ringName + ' تأیید شده است.</div>';
  }

  async function boot() {
    const currentMember = member();
    if (!currentMember || !currentMember.token) {
      location.replace('login.html?return=mosque-portal.html');
      return;
    }

    try {
      const portal = await KanoonApp.api.post({
        action: 'getMosquePortal',
        token: currentMember.token
      });
      if (!portal.selected) {
        location.replace('mosques.html');
        return;
      }

      $('#mosqueName').textContent = portal.mosque.name || 'مسجد انتخاب‌شده';
      $('#mosqueAddress').textContent = [portal.mosque.city, portal.mosque.address].filter(Boolean).join(' · ');

      if (portal.approved) {
        showApprovedState(portal);
        return;
      }

      $('#featuresCard').classList.add('locked');
      $('#featuresCard').classList.remove('coming-soon');
      $('#featuresCard').setAttribute('aria-disabled', 'true');

      if (portal.applicationStatus === 'در انتظار تایید') {
        showMessage('مشخصات شما برای تأیید ارسال شده است. پس از بررسی مربی مجاز، نتیجه در همین صفحه نمایش داده می‌شود.');
        $('#applicationText').textContent = 'درخواست شما در صف بررسی است.';
        return;
      }

      if (new URLSearchParams(location.search).get('required') === '1') {
        showMessage('برای ورود به بازی، ابتدا یکی از حلقه‌های این مسجد را انتخاب و فرم عضویت را تکمیل کن.');
      }

      const rings = await KanoonApp.api.post({
        action: 'listMosqueRings',
        token: currentMember.token,
        mosqueId: portal.mosque.id
      });
      const items = rings.items || [];
      if (!items.length) {
        $('#ringList').innerHTML = '<p class="muted">هنوز حلقه‌ای برای این مسجد تعریف نشده است. با مسئول مسجد تماس بگیر.</p>';
        return;
      }

      $('#ringList').innerHTML = items.map(ring =>
        '<div class="ring"><div><b>' + escapeHtml(ring.name) +
        '</b><div class="muted">' + escapeHtml(ring.description || '') +
        '</div></div><button type="button" data-ring="' + escapeHtml(ring.id) +
        '">ثبت‌نام</button></div>'
      ).join('');

      $('#ringList').querySelectorAll('[data-ring]').forEach(button => {
        button.addEventListener('click', () => {
          location.href = 'ring-registration.html?ringId=' + encodeURIComponent(button.dataset.ring);
        });
      });
    } catch (error) {
      showMessage(error.message || 'دریافت اطلاعات پنل انجام نشد.');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
