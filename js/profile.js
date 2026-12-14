/* ============================================================================
   پروفایل من — منطق صفحه
   ============================================================================ */

(function (window, document) {
  'use strict';

  var $  = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) {
    return Array.prototype.slice.call((r || document).querySelectorAll(s));
  };

  function toPersian(num) {
    var en = String(num);
    var fa = ['۰','۱','۲','۳','۴','۵','۶','۷','۸','۹'];
    var out = '';
    for (var i = 0; i < en.length; i++) {
      var c = en.charCodeAt(i);
      if (c >= 48 && c <= 57) out += fa[c - 48];
      else out += en.charAt(i);
    }
    return out;
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .split('&').join('&amp;')
      .split('<').join('&lt;')
      .split('>').join('&gt;')
      .split('"').join('&quot;')
      .split("'").join('&#39;');
  }

  function getAPI() {
    return window.KanoonApp && window.KanoonApp.api ? window.KanoonApp.api : null;
  }

  function getToast() {
    return window.KanoonApp && window.KanoonApp.toast ? window.KanoonApp.toast : null;
  }

  function getSession() {
    return window.KanoonApp && window.KanoonApp.session ? window.KanoonApp.session : null;
  }

  function getModal() {
    return window.KanoonApp && window.KanoonApp.modal ? window.KanoonApp.modal : null;
  }

  function toast(msg, type) {
    var t = getToast();
    if (t) {
      if (type === 'error') t.error(msg);
      else t.success(msg);
    } else {
      alert(msg);
    }
  }

  function isValidIranMobile(phone) {
    var p = String(phone || '').trim();
    if (p.length !== 11) return false;
    if (p.charAt(0) !== '0' || p.charAt(1) !== '9') return false;
    for (var i = 0; i < 11; i++) {
      var c = p.charCodeAt(i);
      if (c < 48 || c > 57) return false;
    }
    return true;
  }

  /* ══════════════════════════════════════════════════════════════════════
     State
     ══════════════════════════════════════════════════════════════════════ */

  var state = {
    member: null
  };

  /* ══════════════════════════════════════════════════════════════════════
     Render
     ══════════════════════════════════════════════════════════════════════ */

  function roleEmblemMarkup(key) {
    var paths = {
      owner: '<path d="M5 7h9l-2-2m2 2-2 2M19 17h-9l2 2m-2-2 2-2"/>',
      coach: '<path d="M12 2.8 20 6v5.1c0 5-3.4 8.1-8 10.1-4.6-2-8-5.1-8-10.1V6z"/><path d="m12 7.2 1.35 2.75 3.03.44-2.19 2.14.52 3.02L12 14.12l-2.71 1.43.52-3.02-2.19-2.14 3.03-.44z"/>',
      official: '<path d="M3 14.5c.2-2.5 2.3-4.4 5-4.8l1.1-3.1h5.8l1.1 3.1c2.7.4 4.8 2.3 5 4.8H3z"/><path d="M2.5 15.5h19l-1.7 3H4.2z"/><path d="M12 7.1v2.2"/><path d="m12 7.4.8 1.6 1.8.3-1.3 1.2.3 1.8-1.6-.8-1.6.8.3-1.8-1.3-1.2 1.8-.3z"/>',
      member: '<path d="m12 2.8 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
      unregistered: '<circle cx="12" cy="8" r="3.3"/><path d="M5 20c.5-3.4 3.1-5.3 7-5.3s6.5 1.9 7 5.3"/>'
    };
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (paths[key] || paths.unregistered) + '</svg>';
  }

  function updateMembershipBadge(member, roleOverride) {
    var badge = $('#profileRoleBadge'), hero = $('.profile-hero'), avatar = $('#profileAvatar');
    if (!badge || !avatar) return;
    var roles = ['unregistered','member','official','coach','owner','unknown'];
    function setRole(roleKey) {
      var key = roles.indexOf(roleKey) >= 0 ? roleKey : 'unknown';
      avatar.classList.remove('profile-avatar--unregistered','profile-avatar--member','profile-avatar--official','profile-avatar--coach','profile-avatar--owner','profile-avatar--unknown');
      avatar.classList.add('profile-avatar--' + key);
      if (hero) {
        hero.classList.toggle('profile-hero--registered', key !== 'unregistered' && key !== 'unknown');
        hero.classList.toggle('profile-hero--unregistered', key === 'unregistered' || key === 'unknown');
      }
      var labels = {unregistered:'عضو عادی',member:'عضو حلقه',official:'مسئول مسجد',coach:'مربی حلقه',owner:'توسعه‌دهنده',unknown:'تشخیص نقش ناموفق'};
      badge.className = 'profile-role-badge role-badge--' + key;
      badge.innerHTML = roleEmblemMarkup(key) + '<span>' + labels[key] + '</span>';
      badge.hidden = false;
      var wrap = avatar.parentElement;
      if (wrap) {
        var emblem = wrap.querySelector('.profile-avatar-emblem');
        if (!emblem) {
          emblem = document.createElement('span');
          emblem.className = 'profile-avatar-emblem';
          wrap.appendChild(emblem);
        }
        emblem.className = 'profile-avatar-emblem profile-avatar-emblem--' + key;
        emblem.setAttribute('role', 'img');
        emblem.setAttribute('aria-label', labels[key]);
        emblem.innerHTML = roleEmblemMarkup(key);
      }
    }
    if (roleOverride) { setRole(roleOverride); return; }
    setRole('unknown');
    badge.setAttribute('aria-busy', 'true');
    var api = getAPI();
    if (!member || !member.token || !api) {
      badge.setAttribute('aria-busy', 'false');
      return;
    }
    api.post({ action: 'getMyGameRole', token: member.token }).then(function (res) {
      if (!res || roles.indexOf(res.roleKey) < 0 || res.roleKey === 'unknown') {
        throw new Error('Role response is incomplete');
      }
      setRole(res.roleKey);
      badge.setAttribute('aria-busy', 'false');
    }).catch(function () {
      setRole('unknown');
      badge.setAttribute('aria-busy', 'false');
    });
  }

  async function loadAchievements(member) {
    var grid=$('#achievementGrid'),count=$('#achievementCount'),api=getAPI();
    if(!grid||!api||!member||!member.token)return;
    try{
      var result=await api.post({action:'getMyAchievements',token:member.token});
      var items=Array.isArray(result.achievements)?result.achievements:[];
      if(count)count.textContent=toPersian(result.unlockedCount||0)+' از '+toPersian(result.totalCount||items.length);
      grid.innerHTML=items.map(function(item){
        var unlocked=item.unlocked===true,progress=Math.max(0,Number(item.progress||0)),target=Math.max(1,Number(item.target||1));
        var percent=Math.max(0,Math.min(100,Math.round(progress/target*100)));
        return '<article class="achievement-card'+(unlocked?' is-unlocked':'')+'"><span class="achievement-mark" aria-hidden="true">'+(unlocked?'★':'◇')+'</span><div class="achievement-copy"><strong>'+escapeHtml(item.title)+'</strong><small>'+escapeHtml(item.description)+'</small><div class="achievement-progress" role="progressbar" aria-label="پیشرفت '+escapeHtml(item.title)+'" aria-valuemin="0" aria-valuemax="'+target+'" aria-valuenow="'+progress+'"><span style="width:'+percent+'%"></span></div></div><span class="achievement-status">'+(unlocked?'دریافت‌شده':toPersian(progress)+' / '+toPersian(target))+'</span></article>';
      }).join('')||'<p class="achievement-empty">هنوز دستاوردی برای نمایش وجود ندارد.</p>';
    }catch(error){console.warn('Achievement loading failed:',error);grid.innerHTML='<p class="achievement-empty">دستاوردها فعلاً بارگذاری نشدند.</p>';}
  }

  function renderProfile(member) {
    if (!member) return;

    var firstName = String(member.firstName || '').trim();
    var lastName = String(member.lastName || '').trim();
    var fullName = (firstName + ' ' + lastName).trim() || 'کاربر کانون';
    var initial = firstName ? firstName.charAt(0) : '؟';

    // کارت هویت
    var av = $('#profileAvatar');
    var nm = $('#profileName');
    var ph = $('#profilePhone');

    if (av) {
      if (member.profileImage) {
        av.innerHTML = '<img class="profile-avatar__img" src="' + escapeHtml(member.profileImage) + '" alt="عکس پروفایل">';
        av.classList.add('has-image');
      } else {
        av.textContent = initial;
        av.classList.remove('has-image');
      }
    }
    if (nm) nm.textContent = fullName;
    if (ph) ph.textContent = member.phone || '—';
    updateMembershipBadge(member);

    // اطلاعات
    var map = {
      infoFullName: fullName,
      infoNickname: member.nickname || 'ثبت نشده',
      infoBio: member.bio || 'هنوز چیزی ننوشته‌ای',
      infoJoinDate: member.createdAt ? new Date(member.createdAt).toLocaleDateString('fa-IR') : 'ثبت نشده'
    };

    var keys = Object.keys(map);
    for (var i = 0; i < keys.length; i++) {
      var el = $('#' + keys[i]);
      if (el) el.textContent = map[keys[i]];
    }

    // آمار
    var statPoints = $('#statPoints');
    if (statPoints) statPoints.textContent = toPersian(member.points || 0);
    var bestScore = $('#statBestScore');
    if (bestScore) bestScore.textContent = toPersian(member.bestScore || 0);

    // تعداد روز از عضویت
    var daysEl = $('#statDays');
    if (daysEl && member.createdAt) {
      try {
        var created = new Date(member.createdAt);
        var now = new Date();
        var days = Math.floor((now - created) / (1000 * 60 * 60 * 24));
        if (days < 0) days = 0;
        daysEl.textContent = toPersian(days);
      } catch (e) {
        daysEl.textContent = '—';
      }
    }

    loadAchievements(member);

    // قابلیت‌های آماری بر اساس تنظیمات مسجدی که عضویت آن تأیید شده است.
    loadMosqueProfileFeatures(member);

    // تعداد اردو (از API می‌گیریم)
    loadCampCount(member);
  }

  function renderStaffProfile(staff, roleData) {
    var name = String((roleData && roleData.displayName) || staff.name || 'کاربر حلقه‌یار').trim();
    var roleKey = String((roleData && roleData.roleKey) || staff.roleKey || 'official');
    var avatar = $('#profileAvatar');
    if (avatar) {
      avatar.textContent = name.charAt(0) || '؟';
      avatar.classList.remove('has-image');
    }
    var nameEl = $('#profileName');
    if (nameEl) nameEl.textContent = name;
    var phoneEl = $('#profilePhone');
    if (phoneEl) phoneEl.textContent = String((roleData && roleData.phone) || staff.phone || '—');
    updateMembershipBadge(null, roleKey);

    var values = {
      infoFullName: name,
      infoNickname: String((roleData && roleData.roleLabel) || 'عضو کادر حلقه‌یار'),
      infoJoinDate: '—',
      infoBio: 'حساب سازمانی حلقه‌یار'
    };
    Object.keys(values).forEach(function(key) {
      var el = $('#' + key);
      if (el) el.textContent = values[key];
    });

    ['.profile-stats','.profile-achievements','.profile-actions'].forEach(function(selector) {
      var section = $(selector);
      if (section) section.hidden = true;
    });
    var photoButton = $('#changeProfilePhoto');
    if (photoButton) photoButton.hidden = true;
    var photoInput = $('#profilePhotoInput');
    if (photoInput) photoInput.disabled = true;
    var editModal = $('#editModal');
    if (editModal) editModal.hidden = true;
  }

  async function loadMosqueProfileFeatures(member) {
    var pointsCard = $('#profileStatPoints');
    var bestCard = $('#profileStatBestScore');
    if (pointsCard) pointsCard.hidden = true;
    if (bestCard) bestCard.hidden = true;
    var api = getAPI();
    if (!api || !member || !member.token) return;
    try {
      var result = await api.post({ action: 'listMyMosqueMemberships', token: member.token });
      var approved = (result.items || []).filter(function (item) {
        return String(item.status || '') === 'تأیید شد' && item.mosque;
      }).sort(function (a, b) {
        return String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''));
      });
      var mosque = approved.length ? approved[0].mosque : null;
      if (!mosque) return;
      if (pointsCard) pointsCard.hidden = mosque.showProfilePoints !== true;
      if (bestCard) bestCard.hidden = mosque.showProfileBestScore !== true;
    } catch (error) {
      // در صورت خطا، آمار اختیاری نمایش داده نمی‌شوند؛ پروفایل اصلی بدون اختلال می‌ماند.
      console.warn('Mosque profile features unavailable:', error);
    }
  }

  async function loadCampCount(member) {
    var api = getAPI();
    var el = $('#statCamps');
    if (!api || !el || !member.phone) return;

    try {
      var res = await api.post({
        action: 'listRegistrations',
        token: member.token
      });
      var items = res.items || [];
      var approved = items.filter(function (r) {
        return String(r.status).indexOf('تایید') >= 0;
      });
      el.textContent = toPersian(approved.length);
    } catch (err) {
      // اگه خطا داد، صفر بمونه
      console.error('Camp count error:', err);
      el.textContent = '۰';
    }
  }

  /* ══════════════════════════════════════════════════════════════════════
     Profile photo upload
     ══════════════════════════════════════════════════════════════════════ */

  function imageFileToJpeg(file) {
    return new Promise(function(resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function() { reject(new Error('خواندن عکس ناموفق بود')); };
      reader.onload = function() {
        var image = new Image();
        image.onerror = function() { reject(new Error('فایل عکس قابل‌خواندن نیست')); };
        image.onload = function() {
          var max = 640;
          var scale = Math.min(1, max / Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height));
          var canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round((image.naturalWidth || image.width) * scale));
          canvas.height = Math.max(1, Math.round((image.naturalHeight || image.height) * scale));
          var context = canvas.getContext('2d');
          if (!context) { reject(new Error('پردازش عکس در این مرورگر ممکن نیست')); return; }
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          var url = canvas.toDataURL('image/jpeg', 0.82);
          resolve({base64:url.split(',')[1], mimeType:'image/jpeg'});
        };
        image.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  function handleSessionFailure(err) {
    var message = String(err && err.message || '');
    if (!/نشست|توکن|session|token|منقضی/i.test(message)) return false;
    var session = getSession();
    if (session) session.clearMember();
    toast('نشست قبلی با نسخه فعلی سازگار نیست؛ دوباره با شماره و گذرواژه وارد شو', 'error');
    setTimeout(function() { location.href = 'login.html'; }, 1100);
    return true;
  }

  function setupProfilePhoto() {
    var btn = $('#changeProfilePhoto');
    var input = $('#profilePhotoInput');
    if (!btn || !input) return;
    btn.addEventListener('click', function() {
      if (!state.member || !state.member.token) {
        toast('برای تغییر عکس دوباره وارد شو', 'error');
        return;
      }
      input.click();
    });

    input.addEventListener('change', async function() {
      var file = input.files && input.files[0];
      if (!file) return;
      if (!/^image\/(jpeg|png|webp)$/i.test(file.type || '')) {
        toast('فرمت عکس باید JPG، PNG یا WebP باشد', 'error');
        input.value = '';
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast('حجم عکس باید کمتر از ۵ مگابایت باشد', 'error');
        input.value = '';
        return;
      }
      var api = getAPI();
      if (!api || !state.member || !state.member.token) {
        toast('نشست ورود پیدا نشد؛ دوباره وارد شو', 'error');
        input.value = '';
        return;
      }
      btn.disabled = true;
      btn.textContent = 'در حال ذخیره عکس...';
      try {
        var image = await imageFileToJpeg(file);
        var response = await api.post({
          action: 'uploadProfileImage',
          token: state.member.token,
          base64: image.base64,
          mimeType: image.mimeType
        });
        var updated = Object.assign({}, state.member, response.member || {}, {
          profileImage: response.profileImage || (response.member && response.member.profileImage) || ''
        });
        state.member = updated;
        var session = getSession();
        if (session) session.setMember(updated, updated.token);
        renderProfile(updated);
        if (window.KanoonApp && typeof window.KanoonApp.refreshHeaderAuth === 'function') window.KanoonApp.refreshHeaderAuth();
        toast('عکس پروفایل ذخیره شد ✓');
      } catch (err) {
        console.error('Profile photo upload:', err);
        if (!handleSessionFailure(err)) toast(err.message || 'ذخیره عکس ناموفق بود', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'تغییر عکس پروفایل';
        input.value = '';
      }
    });
  }

  /* ══════════════════════════════════════════════════════════════════════
     Edit Modal
     ══════════════════════════════════════════════════════════════════════ */

  function openEditModal() {
    var m = state.member;
    if (!m) return;

    var fields = {
      editFirstName: m.firstName || '',
      editLastName: m.lastName || '',
      editNickname: m.nickname || '',
      editBio: m.bio || ''
    };

    var keys = Object.keys(fields);
    for (var i = 0; i < keys.length; i++) {
      var el = $('#' + keys[i]);
      if (el) el.value = fields[keys[i]];
    }

    var modal = $('#editModal');
    var modalHelper = getModal();
    if (modal && modalHelper) modalHelper.open(modal);
    else if (modal) modal.classList.add('active');
  }

  function closeEditModal() {
    var modal = $('#editModal');
    var modalHelper = getModal();
    if (modal && modalHelper) modalHelper.close(modal);
    else if (modal) modal.classList.remove('active');
  }

  /* ══════════════════════════════════════════════════════════════════════
     Save Edit
     ══════════════════════════════════════════════════════════════════════ */

  function setupEditForm() {
    var form = $('#editForm');
    var btn = $('#saveEditBtn');
    if (!form) return;

    form.addEventListener('submit', async function (e) {
      e.preventDefault();

      var api = getAPI();
      if (!api) { toast('اتصال به سرور آماده نیست', 'error'); return; }
      if (!state.member || !state.member.phone) {
        toast('ابتدا باید وارد بشی', 'error');
        return;
      }

      var data = {
        phone: state.member.phone,
        firstName: ($('#editFirstName') || {}).value || '',
        lastName: ($('#editLastName') || {}).value || '',
        nickname: ($('#editNickname') || {}).value || '',
        bio: ($('#editBio') || {}).value || ''
      };

      var keys = Object.keys(data);
      for (var i = 0; i < keys.length; i++) {
        data[keys[i]] = String(data[keys[i]]).trim();
      }

      if (!data.firstName) { toast('نام رو وارد کن', 'error'); return; }
      if (!data.lastName)  { toast('نام خانوادگی رو وارد کن', 'error'); return; }
      if (!data.nickname) { toast('نام نمایشی رو وارد کن', 'error'); return; }

      btn.disabled = true;
      btn.textContent = 'در حال ذخیره...';

      try {
        if (!state.member.token) {
          toast('نشست ورود پیدا نشد؛ یک‌بار خارج شو و دوباره وارد شو', 'error');
          return;
        }

        var response = await api.post({
          action: 'updateMember',
          token: state.member.token,
          ...data
        });

        // پاسخ سرور را مبنا قرار می‌دهیم و توکن فعلی را نگه می‌داریم
        var updated = Object.assign({}, state.member, response.member || data);
        state.member = updated;

        // ذخیره در session
        var session = getSession();
        if (session) session.setMember(updated);

        // رندر مجدد
        renderProfile(updated);

        toast('اطلاعات ذخیره شد ✓');
        closeEditModal();

      } catch (err) {
        console.error(err);
        if (!handleSessionFailure(err)) toast(err.message || 'خطا در ذخیره', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'ذخیره تغییرات';
      }
    });

    // بستن مدال
    var modal = $('#editModal');
    if (modal) {
      modal.addEventListener('click', function (e) {
        if (e.target === modal || e.target.hasAttribute('data-close-modal')) {
          closeEditModal();
        }
      });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeEditModal();
    });
  }

  /* ══════════════════════════════════════════════════════════════════════
     Logout
     ══════════════════════════════════════════════════════════════════════ */

  async function doLogout() {
    var session = getSession();
    var member = session && session.getMember ? session.getMember() : null;
    var nativeBridge = window.HalqehNative;
    // Stop account-specific notifications immediately and clear this account's local inbox.
    try {
      if (nativeBridge && typeof nativeBridge.setMemberSessionActive === 'function') nativeBridge.setMemberSessionActive(false);
      if (nativeBridge && typeof nativeBridge.clearPendingPushHistory === 'function') nativeBridge.clearPendingPushHistory();
    } catch (ignore) {}
    try { localStorage.removeItem('hy.notice.list'); } catch (ignore) {}
    // Remove this device from the member's push audience before clearing its session.
    if (member && member.token && nativeBridge && typeof nativeBridge.getFcmToken === 'function' && getAPI()) {
      try {
        var fcmToken = String(nativeBridge.getFcmToken() || '');
        if (fcmToken.length >= 50 && fcmToken.length <= 4096) {
          await getAPI().post({ action: 'unregisterFcmToken', token: member.token, fcmToken: fcmToken });
          try { localStorage.removeItem('hy.fcm.registered.token'); } catch (ignore) {}
        }
      } catch (error) {
        if (window.console && console.warn) console.warn('[HalqehYar] Device notification logout cleanup failed.');
      }
    }
    if (session) {
      session.clearMember();
      session.clearOfficial();
    }
    ['coach_token','coach_name','coach_master','coach_permissions','coach_camp_official'].forEach(function(key) {
      try { sessionStorage.removeItem(key); } catch (ignore) {}
    });
    toast('با موفقیت خارج شدی');
    setTimeout(function () {
      location.replace('login.html');
    }, 450);
  }

  function setupLogout() {
    var b1 = $('#logoutBtn');
    var b2 = $('#logoutBtn2');
    if (b1) b1.addEventListener('click', doLogout);
    if (b2) b2.addEventListener('click', doLogout);
  }

  /* ══════════════════════════════════════════════════════════════════════
     Init
     ══════════════════════════════════════════════════════════════════════ */

  async function init() {
    var session = getSession();
    if (!session) {
      toast('خطای سیستمی', 'error');
      return;
    }

    var member = session.getMember();

    if (member && member.token) {
      if (!member.firstName && !member.lastName) {
        setTimeout(function () {
          toast('پروفایلت رو کامل کن');
          openEditModal();
        }, 800);
      }
      state.member = member;
      renderProfile(member);
      var editBtn = $('#editProfileBtn');
      if (editBtn) editBtn.addEventListener('click', openEditModal);
      setupEditForm();
      setupProfilePhoto();
      setupLogout();
      return;
    }

    var official = session.getOfficial ? session.getOfficial() : null;
    var coach = null;
    try {
      var coachToken = sessionStorage.getItem('coach_token') || '';
      if (coachToken) coach = {
        token: coachToken,
        name: sessionStorage.getItem('coach_name') || 'مربی',
        isMaster: sessionStorage.getItem('coach_master') === '1',
        isCampOfficial: sessionStorage.getItem('coach_camp_official') === '1'
      };
    } catch (ignore) {}

    var staffToken = String((official && official.token) || (coach && coach.token) || '');
    if (!staffToken) {
      if (session.clearMember) session.clearMember();
      toast('برای ورود دوباره اطلاعات حساب را وارد کن', 'error');
      setTimeout(function () { location.href = 'login.html'; }, 900);
      return;
    }

    try {
      var roleData = await getAPI().post({action:'getMyGameRole',token:staffToken});
      var staffName = (official && official.name) || (coach && coach.name) || 'کاربر حلقه‌یار';
      var staffPhone = (official && official.phone) || '';
      renderStaffProfile({name:staffName,phone:staffPhone}, roleData || {});
    } catch (error) {
      toast(error.message || 'اعتبار نشست تأیید نشد؛ دوباره وارد شو', 'error');
      setTimeout(function () { location.replace('login.html'); }, 900);
      return;
    }
    setupLogout();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})(window, document);
