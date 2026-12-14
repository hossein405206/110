(function(){
'use strict';
function boot(){
  if(!window.KanoonApp||!window.KanoonApp.api){setTimeout(boot,60);return}
  var app=window.KanoonApp, podium=document.getElementById('podium'),list=document.getElementById('rankingList'),loading=document.getElementById('podiumLoading'),member=app.session.getMember();
  app.api.get({action:'getGameData'}).then(function(data){
    var rows=(data.allTimeLeaderboard||[]).slice(0,10);
    loading.style.display='none';
    if(!rows.length){
      podium.innerHTML='<div class="ranking-empty"><span>🏆</span><strong>هنوز رکورد تاریخی ثبت نشده</strong><p>اولین نفری باش که وارد جدول قهرمانان می‌شود</p></div>';
      list.innerHTML='';
      return;
    }
    renderPodium(rows,member);
    renderList(rows,member);
  }).catch(function(err){
    loading.textContent=err.message||'دریافت رتبه‌بندی ناموفق بود';
    loading.classList.add('error');
  });
}
function renderPodium(rows,member){
  var order=[1,0,2];
  document.getElementById('podium').innerHTML=order.filter(function(i){return rows[i]}).map(function(i){
    var x=rows[i],rank=i+1,me=member&&x.memberId===member.id;
    return '<div class="podium-item rank-'+rank+(x.registered?' is-registered':' is-unregistered')+(me?' is-me':'')+'">'+
      '<div class="podium-medal">'+(rank===1?'🥇':rank===2?'🥈':'🥉')+'</div>'+
      '<div class="podium-avatar role-ring--'+roleKey(x)+'">'+avatarMarkup(x.profileImage,x.playerName)+'</div>'+
      '<strong class="podium-name">'+esc(x.playerName)+(me?'<small>شما</small>':'')+roleBadgeMarkup(x)+'</strong>'+
      '<b class="podium-score">'+Number(x.score||0).toLocaleString('fa-IR')+'</b>'+
      '<span class="podium-rank">رتبه '+rank.toLocaleString('fa-IR')+'</span>'+
      '</div>';
  }).join('');
}
function renderList(rows,member){
  document.getElementById('rankingList').innerHTML=rows.map(function(x,i){
    var rank=i+1,me=member&&x.memberId===member.id;
    return '<div class="ranking-row rank-'+rank+(x.registered?' is-registered':' is-unregistered')+(me?' is-me':'')+'">'+
      '<div class="ranking-position">'+(rank<=3?(rank===1?'🥇':rank===2?'🥈':'🥉'):rank.toLocaleString('fa-IR'))+'</div>'+
      '<div class="ranking-avatar role-ring--'+roleKey(x)+'">'+avatarMarkup(x.profileImage,x.playerName)+'</div>'+
      '<div class="ranking-name"><strong>'+esc(x.playerName)+'</strong>'+(me?'<small>رکورد شما</small>':'')+roleBadgeMarkup(x)+'</div>'+
      '<div class="ranking-score"><strong>'+Number(x.score||0).toLocaleString('fa-IR')+'</strong><small>رکورد</small></div>'+
      '</div>';
  }).join('');
}
function roleKey(x){var key=String(x&&x.roleKey||'unregistered');return ['member','official','coach','owner','unregistered'].indexOf(key)>=0?key:'unregistered'}
function roleEmblemMarkup(key){var paths={owner:'<path d="M5 7h9l-2-2m2 2-2 2M19 17h-9l2 2m-2-2 2-2"/>',coach:'<path d="M12 2.8 20 6v5.1c0 5-3.4 8.1-8 10.1-4.6-2-8-5.1-8-10.1V6z"/><path d="m12 7.2 1.35 2.75 3.03.44-2.19 2.14.52 3.02L12 14.12l-2.71 1.43.52-3.02-2.19-2.14 3.03-.44z"/>',official:'<path d="M3 14.5c.2-2.5 2.3-4.4 5-4.8l1.1-3.1h5.8l1.1 3.1c2.7.4 4.8 2.3 5 4.8H3z"/><path d="M2.5 15.5h19l-1.7 3H4.2z"/><path d="m12 7.4.8 1.6 1.8.3-1.3 1.2.3 1.8-1.6-.8-1.6.8.3-1.8-1.3-1.2 1.8-.3z"/>',member:'<path d="m12 2.8 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',unregistered:'<circle cx="12" cy="8" r="3.3"/><path d="M5 20c.5-3.4 3.1-5.3 7-5.3s6.5 1.9 7 5.3"/>'};return '<svg viewBox="0 0 24 24" aria-hidden="true">'+(paths[key]||paths.unregistered)+'</svg>'}
function roleBadgeMarkup(x){var key=roleKey(x),labels={member:'عضو حلقه',official:'مسئول مسجد',coach:'مربی حلقه',owner:'توسعه‌دهنده',unregistered:'کاربر عادی'};return '<small class="member-role-badge member-role-badge--'+key+'">'+roleEmblemMarkup(key)+'<span>'+labels[key]+'</span></small>'}
function avatarMarkup(url,name){
  var initial=esc((name||'ع').charAt(0));
  return '<span class="ranking-avatar__fallback">'+initial+'</span>'+(url?'<img src="'+esc(url)+'" alt="" loading="lazy" style="position:absolute;inset:0;display:block;width:100%;height:100%;max-width:100%;max-height:100%;object-fit:cover;border-radius:inherit" onerror="this.remove()">':'');
}
function esc(s){return String(s||'').replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();