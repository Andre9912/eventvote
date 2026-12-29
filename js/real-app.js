/* EventVote 2.0 — Supabase-backed MVP */
"use strict";
const votingRequests = new Set();
const $ = (s, r=document) => r.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const initials = n => String(n||"?").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase();
const fmtDate = d => d ? new Intl.DateTimeFormat("ru-RU",{day:"numeric",month:"long",year:"numeric"}).format(new Date(d+"T12:00:00")) : "Дата уточняется";
const fmtTime = d => new Intl.DateTimeFormat("ru-RU",{hour:"2-digit",minute:"2-digit"}).format(new Date(d));
const icon = (name) => {
 const paths={home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',users:'<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 8v6M23 11h-6"/>',bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.5-.9l.3-1.8H16l.3 1.8a8 8 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1-.1 1.7Z"/>',plus:'<path d="M12 5v14M5 12h14"/>',chat:'<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-4.5a9 9 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 4H13a8.5 8.5 0 0 1 8 7.5Z"/>',poll:'<path d="M4 19V5M4 19h17M8 15l3-4 3 2 5-7"/>',link:'<path d="M10 13a5 5 0 0 0 7.1 0l3-3A5 5 0 0 0 13 2.9l-1.7 1.7M14 11a5 5 0 0 0-7.1 0l-3 3A5 5 0 0 0 11 21.1l1.7-1.7"/>',logout:'<path d="M10 17l5-5-5-5M15 12H3M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/>',arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',pin:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>'};
 return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(paths[name]||paths.calendar)+'</svg>';
};
const root=$("#root");
let client=null, session=null, profile=null, syncChannel=null, appUserId=null, appStartPromise=null, pendingSignupEmail=null, recoveryMode=location.hash.includes("type=recovery")||location.hash.includes("reset-password"), events=[], current=null, tab="overview", chatChannel=null, busy=false, eventFilter="active", longPressTimer=null, suppressCardClick=false;
const toast = msg => {let n=document.createElement("div");n.className="toast";n.textContent=msg;document.body.append(n);setTimeout(()=>n.remove(),3300)};
const setBusy = v => {busy=v;document.querySelectorAll("button[type=submit]").forEach(b=>b.disabled=v)};
const initialsAvatar = name => '<span class="avatar">'+esc(initials(name))+'</span>';
function loading(){root.innerHTML='<div class="loading"><div><div class="spinner"></div>Загружаем EventVote</div></div>'}
function brand(){return '<div class="brand"><img src="assets/logo.png" alt="Логотип"></div>'}
function authView(mode="login",email=""){
 const signup=mode==="signup";
 const verify=mode==="verify";
 const reset=mode==="reset";
 const newPassword=mode==="new-password";
 if(verify){
  root.innerHTML='<div class="auth-wrap"><section class="auth-art"><div><h1>Почти готово. Осталось подтвердить почту.</h1><p>Мы отправили письмо с кодом или ссылкой для подтверждения. Код можно ввести ниже, а по ссылке достаточно перейти из письма.</p></div><small>EventVote · Совместное планирование</small></section><section class="auth-panel"><div class="auth-form-brand"><img src="assets/logo.png" alt="Логотип EventVote"></div><form class="auth-box" id="auth-form" data-mode="verify"><div class="eyebrow">ПОДТВЕРЖДЕНИЕ ПОЧТЫ</div><h2>Проверь почту</h2><p>Код подтверждения отправлен на <b>'+esc(email)+'</b>. Проверь также папку «Спам».</p><input type="hidden" name="email" value="'+esc(email)+'"><div class="field"><label>Код из письма</label><input name="token" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" minlength="6" required placeholder="000000" class="otp-input"></div><button class="btn btn-primary" type="submit" style="width:100%">Подтвердить почту</button><div class="auth-switch"><button class="text-btn" type="button" data-resend="signup">Отправить письмо повторно</button></div><div class="auth-switch"><button class="text-btn" type="button" data-auth="signup">Изменить адрес</button></div><div class="auth-switch"><button class="text-btn" type="button" data-auth="login">Вернуться ко входу</button></div></form></section></div>';
  return;
 }
 if(reset){
  root.innerHTML='<div class="auth-wrap"><section class="auth-art"><div><h1>Вернём доступ к аккаунту.</h1><p>Укажи адрес регистрации. Мы отправим безопасную ссылку для смены пароля.</p></div><small>EventVote · Совместное планирование</small></section><section class="auth-panel"><div class="auth-form-brand"><img src="assets/logo.png" alt="Логотип EventVote"></div><form class="auth-box" id="auth-form" data-mode="reset"><div class="eyebrow">ВОССТАНОВЛЕНИЕ ДОСТУПА</div><h2>Забыли пароль?</h2><p>Письмо для восстановления придёт на адрес, указанный при регистрации.</p><div class="field"><label>Электронная почта</label><input name="email" type="email" autocomplete="email" required value="'+esc(email||localStorage.getItem("eventvote:last-email")||"")+'" placeholder="name@example.com"></div><button class="btn btn-primary" type="submit" style="width:100%">Отправить ссылку</button><div class="auth-switch"><button class="text-btn" type="button" data-auth="login">Назад ко входу</button></div></form></section></div>';
  return;
 }
 if(newPassword){
  root.innerHTML='<div class="auth-wrap"><section class="auth-art"><div><h1>Новый пароль. Новый вход.</h1><p>Придумай пароль, который не используешь на других сайтах.</p></div><small>EventVote · Совместное планирование</small></section><section class="auth-panel"><div class="auth-form-brand"><img src="assets/logo.png" alt="Логотип EventVote"></div><form class="auth-box" id="auth-form" data-mode="new-password"><div class="eyebrow">ЗАЩИТА АККАУНТА</div><h2>Создай новый пароль</h2><p>Используй не менее 12 символов.</p><div class="field"><label>Новый пароль</label><input name="password" type="password" minlength="12" autocomplete="new-password" required placeholder="Не менее 12 символов"></div><div class="field"><label>Повтори пароль</label><input name="password_confirm" type="password" minlength="12" autocomplete="new-password" required placeholder="Повтори новый пароль"></div><button class="btn btn-primary" type="submit" style="width:100%">Сохранить новый пароль</button><div class="auth-switch"><button class="text-btn" type="button" data-auth="login">Вернуться ко входу</button></div></form></section></div>';
  return;
 }
 root.innerHTML='<div class="auth-wrap"><section class="auth-art"><div><h1>Планы становятся проще, когда решаете вместе.</h1><p>Обсуждайте детали, выбирайте варианты и собирайте общий план в одном месте.</p></div><small>EventVote · Совместное планирование</small></section><section class="auth-panel"><div class="auth-form-brand"><img src="assets/logo.png" alt="Логотип EventVote"><div><h1>Добро пожаловать в EventVote</h1><p>Планируйте встречи вместе</p></div></div><form class="auth-box" id="auth-form" data-mode="'+(signup?"signup":"login")+'"><div class="eyebrow">ВАШЕ ПРОСТРАНСТВО ДЛЯ ПЛАНОВ</div><h2>'+(signup?"Создать аккаунт":"С возвращением")+'</h2><p>'+(signup?"Зарегистрируйтесь один раз, чтобы создавать события и приглашать участников.":"Войдите в свой аккаунт. Регистрация повторно не нужна.")+'</p>'+(signup?'<div class="field"><label>Как к вам обращаться</label><input name="name" autocomplete="name" maxlength="60" required placeholder="Ваше имя"></div>':'')+'<div class="field"><label>Электронная почта</label><input name="email" type="email" autocomplete="email" required value="'+esc(email||localStorage.getItem("eventvote:last-email")||"")+'" placeholder="name@example.com"></div><div class="field"><label>Пароль</label><div class="password-control"><input id="auth-password" name="password" type="password" minlength="'+(signup?12:8)+'" autocomplete="'+(signup?"new-password":"current-password")+'" required placeholder="'+(signup?"Не менее 12 символов":"Твой пароль")+'"><button type="button" class="password-toggle" data-toggle-password aria-label="Показать пароль" aria-pressed="false">'+eyeIcon(false)+'</button></div>'+(signup?'<small class="muted">От 12 символов. Не используй пароль от других сервисов.</small>':'')+'</div><button class="btn btn-primary" type="submit" style="width:100%;margin-top:8px">'+(signup?"Зарегистрироваться":"Войти")+'</button><div class="auth-switch">'+(signup?"Уже есть аккаунт?":"Впервые в EventVote?")+' <button class="text-btn" type="button" data-auth="'+(signup?"login":"signup")+'">'+(signup?"Войти":"Создать аккаунт")+'</button></div>'+(signup?'<p class="tiny" style="text-align:center;margin-top:18px">Продолжая, ты принимаешь <a href="legal/terms.html" target="_blank" rel="noopener">Условия использования</a> и <a href="legal/privacy.html" target="_blank" rel="noopener">Политику конфиденциальности</a>.</p>':'<div class="auth-switch"><button class="text-btn" type="button" data-auth="reset">Забыли пароль?</button></div>')+'</form></section></div>';
}
function eyeIcon(show){return show?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a15 15 0 0 1-3.1 3.9M6.2 6.2C3.5 8 2 12 2 12s3.5 7 10 7a10 10 0 0 0 4-.8"/></svg>'}
function shell(content,active="home"){
 const nav=[["home","Главная","home"],["events","Мероприятия","calendar"],["create","Создать","plus"],["invites","Приглашения","users"],["profile","Профиль","settings"]];
 root.innerHTML='<div class="app"><aside class="sidebar"><div class="nav-label">РАБОЧЕЕ ПРОСТРАНСТВО</div><nav class="nav">'+nav.map(([id,label,ico])=>id==="create"?'<button type="button" class="nav-create" data-action="create" aria-label="Создать событие" title="Создать событие">'+icon(ico)+'<span>'+label+'</span></button>':'<button data-page="'+id+'" class="'+(active===id?"active":"")+'">'+icon(ico)+'<span>'+label+'</span></button>').join("")+'</nav><div class="sidebar-foot">'+initialsAvatar(profile?.display_name||session?.user?.email||"")+'<div class="profile-copy"><strong>'+esc(profile?.display_name||"Пользователь")+'</strong><small>'+esc(session?.user?.email||"")+'</small></div></div></aside><main class="main"><header class="topbar"><div class="mobile-brand"><div class="brand"><img src="assets/logo.png" alt="EventVote"><strong>event<span>vote</span></strong></div></div><div class="topbar-actions"><button class="icon-btn" data-page="notifications" aria-label="Уведомления">'+icon("bell")+'</button><button class="icon-btn" data-action="logout" aria-label="Выйти">'+icon("logout")+'</button></div></header><div class="page">'+content+'</div></main></div>';
}
function empty(title,desc,action){return '<div class="empty"><div class="empty-mark" aria-hidden="true"><span>EV</span></div><h3>'+title+'</h3><p>'+desc+'</p>'+(action||"")+'</div>'}
function manageEvent(eventId){
 const e=events.find(x=>x.id===eventId);if(!e)return;
 const m=(e.event_members||[]).find(x=>x.user_id===session.user.id);if(!m)return;
 current=e;
 const archived=!!m.archived_at, organizer=m.role==="organizer";
 let html='<div class="event-manage-title"><b>'+esc(e.title)+'</b><small>'+(organizer?"Ты организатор":"Ты участник")+'</small></div><div class="event-manage-actions">';
 html+='<button type="button" data-event-action="'+(archived?"restore":"archive")+'"><span>▣</span><span><b>'+(archived?"Вернуть из архива":"В архив")+'</b><small>'+(archived?"Снова показывать среди активных":"Скрыть событие только у себя")+'</small></span></button>';
 if(organizer)html+='<button type="button" data-event-action="transfer"><span>♙</span><span><b>Передать права</b><small>Назначить другого организатора</small></span></button>';
 if(!organizer)html+='<button type="button" data-event-action="leave"><span>↗</span><span><b>Покинуть группу</b><small>Выйти из события и его обсуждения</small></span></button>';
 if(organizer)html+='<button type="button" class="danger" data-event-action="delete"><span>⌫</span><span><b>Удалить группу</b><small>Удалить событие и связанные данные для всех</small></span></button>';
 html+='</div>';
 const f=modal("Управление мероприятием",html,"Закрыть");f.querySelector(".modal-actions").innerHTML='<button class="btn btn-outline" type="button" data-close>Готово</button>';f.classList.add("event-manage-modal");
 f.addEventListener("click",async ev=>{const b=ev.target.closest("[data-event-action]");if(!b)return;const action=b.dataset.eventAction;f.querySelectorAll("[data-event-action]").forEach(x=>x.disabled=true);
 try{
  if(action==="archive"||action==="restore"){const {error}=await client.from("event_members").update({archived_at:action==="archive"?new Date().toISOString():null}).eq("event_id",e.id).eq("user_id",session.user.id);if(error)throw error;$("#modal-wrap")?.remove();await loadEvents();toast(action==="archive"?"Событие перемещено в архив":"Событие возвращено");eventsPage();return}
  if(action==="leave"){$("#modal-wrap")?.remove();const confirm=modal("Покинуть группу?",'<p>Ты потеряешь доступ к чату и голосованиям этого события. Вернуться можно будет по приглашению.</p>',"Покинуть");confirm.querySelector('[type="submit"]').classList.add("btn-danger");confirm.onsubmit=async x=>{x.preventDefault();try{const {error}=await client.from("event_members").update({status:"left"}).eq("event_id",e.id).eq("user_id",session.user.id);if(error)throw error;$("#modal-wrap")?.remove();current=null;await loadEvents();eventsPage();toast("Ты покинул группу")}catch(err){toast(errorText(err))}};return}
  if(action==="transfer"){$("#modal-wrap")?.remove();const {data,error}=await client.from("event_members").select("user_id,role,status,profiles(display_name)").eq("event_id",e.id).eq("status","joined");if(error)throw error;const list=data.filter(x=>x.role==="member");if(!list.length){toast("В группе пока нет других участников");return}const body='<p>Выбери нового организатора:</p>'+list.map(x=>'<label class="transfer-choice"><input type="radio" name="new_organizer" value="'+x.user_id+'" required><span>'+esc(x.profiles?.display_name||"Участник")+'</span></label>').join("");const fm=modal("Передать права",body,"Передать");fm.onsubmit=async x=>{x.preventDefault();const id=new FormData(fm).get("new_organizer");if(!id)return;try{const {error}=await client.rpc("transfer_event_organizer",{p_event_id:e.id,p_new_organizer_id:id});if(error)throw error;$("#modal-wrap")?.remove();toast("Права переданы");await loadEvents();eventsPage()}catch(err){toast(errorText(err))}};return}
  if(action==="delete"){$("#modal-wrap")?.remove();const confirm=modal("Удалить группу навсегда?",'<p>Будут удалены событие, участники, переписка, опросы и связанные данные. Восстановить их не получится.</p><p><b>'+esc(e.title)+'</b></p>',"Удалить навсегда");confirm.querySelector('[type="submit"]').classList.add("btn-danger");confirm.onsubmit=async x=>{x.preventDefault();try{const {error}=await client.from("events").delete().eq("id",e.id);if(error)throw error;$("#modal-wrap")?.remove();current=null;await loadEvents();eventsPage();toast("Группа удалена")}catch(err){toast(errorText(err))}};return}
 }catch(err){toast(errorText(err));f.querySelectorAll("[data-event-action]").forEach(x=>x.disabled=false)}
 });
}
function eventCard(e){
 const p=e.event_plans?.[0]||e.event_plans||{};
 const dt=p.event_date?new Date(p.event_date+"T12:00:00"):null;
 const day=dt?new Intl.DateTimeFormat("ru-RU",{day:"2-digit"}).format(dt):"—";
 const month=dt?new Intl.DateTimeFormat("ru-RU",{month:"short"}).format(dt).replace(".","").toUpperCase():"ДАТА";
 const status=e.status==="confirmed"?"План утверждён":e.status==="completed"?"Завершено":"Планирование";
 return '<article class="event-card" data-event-card="'+e.id+'" tabindex="0" aria-label="Открыть событие: '+esc(e.title)+'"><div class="event-card-top"><div class="date-chip"><b>'+day+'</b><small>'+month+'</small></div><span class="status '+(e.status==="confirmed"?"done":"open")+'">'+status+'</span><button class="event-more" type="button" data-manage-event="'+e.id+'" aria-label="Управление мероприятием">⋯</button></div><button class="event-card-open" type="button" data-open="'+e.id+'"><h3>'+esc(e.title)+'</h3><p>'+(p.start_time?esc(p.start_time.slice(0,5))+" · ":"")+(p.place_name?esc(p.place_name):"Место уточняется")+'</p><div class="event-card-foot"><span>'+esc(e.category||"Событие")+'</span><span>Открыть '+icon("arrow")+'</span></div></button></article>';
}
function dashboard(){
 const upcoming=events.filter(e=>e.status!=="completed"&&e.status!=="cancelled"&&!(e.event_members||[]).find(m=>m.user_id===session.user.id)?.archived_at);
 const content='<section class="home-hero"><div class="home-hero-copy"><div class="eyebrow">ТВОЁ ПРОСТРАНСТВО</div><h1>Мои события</h1><p>Всё, о чём вы договорились вместе.</p><button class="btn btn-primary" data-action="create">Создать событие</button></div><div class="home-hero-brand"><img src="assets/logo.png" alt="Логотип EventVote"></div></section><div class="section-head"><div><h2>Ближайшие события</h2><p>Открой событие, чтобы продолжить обсуждение.</p></div><button class="text-btn" data-page="events">Все события →</button></div>'+(upcoming.length?'<div class="event-grid">'+upcoming.map(eventCard).join("")+'</div>':empty("Пока нет событий","Создай первое событие и пригласи участников по ссылке.",'<button class="btn btn-primary" data-action="create">Создать событие</button>'));
 shell(content,"home");
}
function eventsPage(){
 const visible=events.filter(e=>{const m=(e.event_members||[]).find(x=>x.user_id===session.user.id);return eventFilter==="archive"?!!m?.archived_at:!m?.archived_at});
 const content='<div class="eyebrow">ТВОИ ПЛАНЫ</div><div class="page-head"><div><h1>Мероприятия</h1><p>'+visible.length+' событий</p></div><button class="btn btn-primary" data-action="create">Создать событие</button></div><div class="event-filter"><button class="'+(eventFilter==="active"?"active":"")+'" data-event-filter="active">Активные</button><button class="'+(eventFilter==="archive"?"active":"")+'" data-event-filter="archive">Архив</button></div>'+(visible.length?'<div class="event-grid">'+visible.map(eventCard).join("")+'</div>':empty(eventFilter==="archive"?"Архив пуст":"Здесь пока пусто",eventFilter==="archive"?"Сюда можно убрать события, которые больше не нужны на главном экране.":"Создай событие или открой приглашение, чтобы присоединиться.",eventFilter==="active"?'<button class="btn btn-primary" data-action="create">Создать событие</button>':""));
 shell(content,"events");
}
async function loadEvents(){
 const {data,error}=await client.from("events").select("id,title,description,category,status,created_at,event_members!inner(user_id,status,role,archived_at),event_plans(event_date,start_time,place_name)").eq("event_members.user_id",session.user.id).eq("event_members.status","joined").order("created_at",{ascending:false});
 if(error)throw error;events=data||[];
}
async function loadProfile(){
 const {data,error}=await client.from("profiles").select("id,username,display_name,avatar_url,bio").eq("id",session.user.id).maybeSingle();
 if(error)throw error;profile=data||{display_name:session.user.email?.split("@")[0]||"Пользователь"};
}
function subscribeAppSync(){
 if(syncChannel)client.removeChannel(syncChannel);
 syncChannel=client.channel("eventvote-app-sync-"+session.user.id)
  .on("postgres_changes",{event:"*",schema:"public",table:"events"},scheduleAppRefresh)
  .on("postgres_changes",{event:"*",schema:"public",table:"event_members"},scheduleAppRefresh)
  .on("postgres_changes",{event:"*",schema:"public",table:"event_plans"},scheduleAppRefresh)
  .on("postgres_changes",{event:"*",schema:"public",table:"polls"},scheduleAppRefresh)
  .on("postgres_changes",{event:"*",schema:"public",table:"poll_options"},scheduleAppRefresh)
  .on("postgres_changes",{event:"*",schema:"public",table:"poll_votes"},scheduleAppRefresh)
  .on("postgres_changes",{event:"*",schema:"public",table:"notifications",filter:"user_id=eq."+session.user.id},scheduleAppRefresh)
  .subscribe();
}
let appRefreshTimer=null, appRefreshRunning=false, appRefreshQueued=false;
function scheduleAppRefresh(){
 clearTimeout(appRefreshTimer);
 appRefreshTimer=setTimeout(async()=>{
  if(!session||appRefreshRunning){appRefreshQueued=true;return}
  appRefreshRunning=true;
  try{
   const activeId=current?.id||null, activeTab=tab;
   await loadEvents();
   if(activeId&&events.some(e=>e.id===activeId)){
    const {data,error}=await client.from("events").select("*,event_members(user_id,role,status,profiles(display_name,username,avatar_url)),event_plans(*)").eq("id",activeId).single();
    if(error)throw error;
    current=data;tab=activeTab;await renderEvent();
   }else if(activeId){current=null;dashboard()}
   else if($("#root .app"))dashboard();
  }catch(e){console.warn("EventVote sync refresh failed",e)}
  finally{appRefreshRunning=false;if(appRefreshQueued){appRefreshQueued=false;scheduleAppRefresh()}}
 },180);
}
function modal(title,body,submitLabel="Сохранить"){
 const wrap=document.createElement("div");wrap.className="modal-backdrop";wrap.id="modal-wrap";
 wrap.innerHTML='<form class="modal" id="modal-form"><div class="modal-head"><h2>'+title+'</h2><button class="close" type="button" data-close>'+icon("close")+'</button></div>'+body+'<div class="modal-actions"><button class="btn btn-outline" type="button" data-close>Отмена</button><button class="btn btn-primary" type="submit">'+submitLabel+'</button></div></form>';
 document.body.append(wrap);wrap.addEventListener("click",e=>{if(e.target===wrap||e.target.closest("[data-close]"))wrap.remove()});return wrap.querySelector("form");
}
document.addEventListener("keydown",e=>{if(e.key==="Escape")document.querySelectorAll(".modal-backdrop").forEach(m=>m.remove())});
window.addEventListener("popstate",()=>{if(session)routeInviteOrHome()});
function createModal(){
 const today=new Date().toISOString().slice(0,10);
 const undecided=(name,label)=>'<label class="undecided-toggle"><input type="checkbox" name="'+name+'" checked><span>'+label+'</span></label>';
 const body='<div class="create-intro"><div class="create-brand"><img src="assets/logo.png" alt="EventVote"></div><div><span class="eyebrow">НОВОЕ СОБЫТИЕ</span><p>Соберите всех в одном месте и решите детали вместе.</p></div></div><div class="create-section"><div class="create-section-title"><span class="step-number">01</span><div><b>Что планируем?</b><small>Название и немного контекста</small></div></div><div class="field create-title-field"><label>Название события <i>Обязательно</i></label><input name="title" maxlength="120" required autofocus placeholder="Например, поездка в Петербург"></div><div class="field"><label>Описание <span>Необязательно</span></label><textarea name="description" maxlength="2000" rows="3" placeholder="Расскажите участникам, что задумали..."></textarea></div><div class="field"><label>Тип события</label><select name="category"><option value="">Выберите категорию</option><option>Встреча</option><option>Праздник</option><option>Поездка</option><option>Отдых</option><option>Другое</option></select></div></div><div class="create-section"><div class="create-section-title"><span class="step-number">02</span><div><b>Когда и где?</b><small>Отметь, что уже известно. Остальное выберете вместе.</small></div></div><div class="create-fields-grid"><div class="field"><label>Дата</label><input name="date" type="date" min="'+today+'" disabled>'+undecided("date_undecided","Пока не определились")+'</div><div class="field"><label>Время</label><input name="time" type="time" disabled>'+undecided("time_undecided","Пока не определились")+'</div></div><div class="field"><label>Место встречи</label><input name="place" maxlength="180" placeholder="Город, адрес или заведение" disabled>'+undecided("place_undecided","Место пока не выбрали")+'</div></div><div class="create-section create-section-last"><div class="create-section-title"><span class="step-number">03</span><div><b>Бюджет</b><small>Ориентир на одного участника</small></div></div><div class="field budget-field"><div class="budget-input-wrap"><input name="budget" type="number" min="0" step="100" placeholder="Например, 2 000" disabled><span>₽ / человек</span></div>'+undecided("budget_undecided","С бюджетом тоже определимся позже")+'</div></div><div class="create-privacy">'+icon("users")+'<span><b>Только для приглашённых</b><small>Событие будет приватным. Присоединиться смогут только участники по ссылке.</small></span></div>';
 const f=modal("Создать событие",body,"Создать событие");f.classList.add("create-modal");
 f.addEventListener("change",ev=>{const check=ev.target.closest(".undecided-toggle input");if(!check)return;const field=check.closest(".field");const control=field?.querySelector('input:not([type="checkbox"])');if(control){control.disabled=check.checked;if(check.checked)control.value="";}});
 f.onsubmit=async ev=>{ev.preventDefault();if(busy)return;setBusy(true);try{const d=new FormData(f),title=String(d.get("title")||"").trim();if(!title){toast("Добавь название события.");return}const {data:authData,error:authError}=await client.auth.getUser();if(authError)throw authError;const user=authData?.user;if(!user){toast("Сессия закончилась. Войди в аккаунт заново.");authView("login");return}const {data,error}=await client.from("events").insert({creator_id:user.id,title,description:String(d.get("description")||""),category:String(d.get("category")||"")||null,is_private:true}).select("id").single();if(error)throw error;const eventId=data.id;try{const {error:pe}=await client.from("event_plans").upsert({event_id:eventId,event_date:d.get("date_undecided")?null:(d.get("date")||null),start_time:d.get("time_undecided")?null:(d.get("time")||null),place_name:d.get("place_undecided")?null:(String(d.get("place")||"").trim()||null),budget_per_person:d.get("budget_undecided")?null:(d.get("budget")?Number(d.get("budget")):null)});if(pe)throw pe}catch(planError){console.error("EventVote event plan save failed",planError);toast("Событие создано, но детали плана не сохранились: "+errorText(planError));await loadEvents();$("#modal-wrap")?.remove();await openEvent(eventId);return}$("#modal-wrap")?.remove();await loadEvents();toast("Событие сохранено в аккаунте");await openEvent(eventId)}catch(e){toast(errorText(e))}finally{setBusy(false)}};
}
function confirmLogout(){
 const f=modal("Выйти из аккаунта?",'<div class="logout-confirm"><div class="logout-symbol">'+icon("logout")+'</div><p>Вы действительно хотите выйти из своего аккаунта EventVote?</p><small>Чтобы продолжить пользоваться событиями, потребуется войти снова.</small></div>',"Да, выйти");
 f.classList.add("confirm-modal");f.querySelector('[type="submit"]').classList.add("btn-danger");
 f.onsubmit=async ev=>{ev.preventDefault();if(busy)return;setBusy(true);try{const {error}=await client.auth.signOut();if(error)throw error;$("#modal-wrap")?.remove()}catch(e){toast(errorText(e))}finally{setBusy(false)}};
}
function errorText(e){const m=String(e?.message||e||"Неизвестная ошибка");if(m.includes("Invalid login"))return"Неверная почта или пароль.";if(m.includes("already registered"))return"Этот адрес уже зарегистрирован.";if(m.includes("Email not confirmed"))return"Сначала подтверди адрес электронной почты по ссылке из письма.";if(m.includes("Token has expired")||m.includes("otp_expired"))return"Срок действия кода истёк. Запроси новое письмо.";if(m.includes("Invalid token")||m.includes("otp"))return"Код подтверждения неверный или устарел. Проверь письмо и попробуй ещё раз.";if(m.includes("User already registered"))return"Этот адрес уже зарегистрирован. Войди в аккаунт.";if(m.includes("AUTH_REQUIRED"))return"Войди в аккаунт, чтобы принять приглашение.";return m}
async function openEvent(id, updateUrl=true){
 loading();if(chatChannel){await client.removeChannel(chatChannel);chatChannel=null}
 const {data,error}=await client.from("events").select("*,event_members(user_id,role,status,profiles(display_name,username,avatar_url)),event_plans(*)").eq("id",id).single();
 if(error){toast(errorText(error));await dashboard();return}
 current=data;tab="overview";if(updateUrl)history.pushState({eventId:id},"",location.pathname+"#event="+encodeURIComponent(id));await renderEvent();
}
async function renderEvent(){
 if(!current)return;
 const e=current,p=Array.isArray(e.event_plans)?e.event_plans[0]:e.event_plans;
 const members=(e.event_members||[]).filter(m=>m.status==="joined");
 let body="";
 if(tab==="overview"){
  const {data:polls}=await client.from("polls").select("id,title,kind,status,multiple_choice,is_anonymous,results_visible_before_close,closes_at,poll_options(id,label,position)").eq("event_id",e.id).order("created_at",{ascending:false});
  body='<div class="two-col"><section class="card panel"><h3>План события</h3><div class="member-row"><div class="avatar">'+icon("calendar")+'</div><div><b>'+ (p?.event_date?fmtDate(p.event_date):"Дата пока не выбрана")+'</b><small>'+(p?.start_time?esc(p.start_time.slice(0,5)):"Время уточняется")+'</small></div></div><div class="member-row"><div class="avatar">'+icon("pin")+'</div><div><b>'+(esc(p?.place_name||"Место не выбрано"))+'</b><small>'+(p?.place_address?esc(p.place_address):"Можно предложить варианты в голосовании")+'</small></div></div><div class="member-row"><div class="avatar">₽</div><div><b>'+(p?.budget_per_person!=null?Number(p.budget_per_person).toLocaleString("ru-RU")+" ₽ на человека":"Бюджет не определён")+'</b><small>Бюджет на человека</small></div></div>'+(members.find(m=>m.user_id===session.user.id)?.role==="organizer"?'<button class="btn btn-outline" data-action="edit-plan">Изменить план</button>':'<p class="tiny muted">План может менять организатор.</p>')+'</section><section class="card panel"><h3>Участники · '+members.length+'</h3>'+members.map(m=>'<button class="member-row member-profile-link" data-profile="'+m.user_id+'">'+initialsAvatar(m.profiles?.display_name||"Участник")+'<span><b>'+esc(m.profiles?.display_name||"Участник")+'</b><small>'+(m.role==="organizer"?"Организатор":"Участник")+'</small></span><span class="member-open">Профиль '+icon("arrow")+'</span></button>').join("")+'<button class="btn btn-soft" data-action="invite">Пригласить участников</button></section></div><div class="section-head"><h2>Голосования</h2><button class="btn btn-outline" data-action="new-poll">'+icon("plus")+' Новое голосование</button></div>'+(polls?.length?polls.map(x=>'<div class="poll"><h4>'+esc(x.title)+'</h4><small>'+(x.status==="open"?"Открыто":"Завершено")+' · '+(x.poll_options||[]).length+' вариантов</small><div style="margin-top:12px"><button class="btn btn-soft btn-sm" data-poll="'+x.id+'">Открыть голосование</button></div></div>').join(""):empty("Пока нечего выбирать","Создай голосование, чтобы группа могла договориться.",'<button class="btn btn-primary" data-action="new-poll">Создать голосование</button>'));
 }
 if(tab==="chat"){
  const {data:msgs,error}=await client.from("messages").select("id,content,sender_id,created_at,deleted_at,profiles!messages_sender_id_fkey(display_name),message_reactions(reaction,user_id)").eq("event_id",e.id).is("deleted_at",null).order("created_at",{ascending:true}).limit(150);
  if(error)throw error;
  body='<section class="card panel chat-panel"><div class="chat-heading"><div><h3>Обсуждение</h3><p>Общайтесь с участниками события</p></div><span class="chat-secure-label">Чат события</span></div><div class="chat-log" id="chat-log">'+(msgs||[]).map(messageHtml).join("")+'</div><form class="chat-form" id="chat-form"><input name="content" maxlength="4000" placeholder="Написать сообщение…" autocomplete="off" required><button class="btn btn-primary" type="submit" aria-label="Отправить">'+icon("arrow")+'</button></form></section>';
 }
 if(tab==="members")body='<section class="card panel"><h3>Участники события</h3>'+members.map(m=>memberManageRow(m,members.some(x=>x.user_id===session.user.id&&x.role==="organizer"))).join("")+'<button class="btn btn-primary" data-action="invite">Создать ссылку-приглашение</button>'+(members.find(m=>m.user_id===session.user.id)?.role!=="organizer"?'<button class="btn btn-danger" data-action="leave-event" style="margin-left:8px">Покинуть событие</button>':'<p class="tiny muted" style="margin-top:14px">Ты организатор. Перед выходом нужно передать управление другому участнику.</p>')+'</section>';
 if(tab==="polls")body=await pollsView(e.id);
 shell('<button class="text-btn" data-page="events">← Все события</button><section class="event-summary"><div class="event-summary-top"><div><div class="event-summary-label">МЕРОПРИЯТИЕ</div><h1>'+esc(e.title)+'</h1><p>'+esc(e.description||"Общий план и детали встречи")+'</p></div><span class="event-status-pill">'+(e.status==="confirmed"?"План подтверждён":"Планирование")+'</span></div><div class="event-summary-details"><div class="event-summary-detail"><span>Дата и время</span><b>'+(p?.event_date?fmtDate(p.event_date):"Пока не выбрана")+(p?.start_time?" · "+esc(p.start_time.slice(0,5)):"")+'</b></div><div class="event-summary-detail"><span>Участники</span><b>'+members.length+'</b></div></div><div class="event-summary-actions"><button class="btn btn-primary" data-action="invite">Пригласить по ссылке</button><button class="btn btn-outline" data-action="share-event">Поделиться событием</button>'+ (members.find(m=>m.user_id===session.user.id)?.role==="organizer"?'<button class="btn btn-outline" data-action="edit-plan">Изменить план</button><button class="btn btn-outline" data-action="event-status" data-status="'+(e.status==="planning"?"confirmed":e.status==="confirmed"?"completed":"planning")+'">'+(e.status==="planning"?"Утвердить план":e.status==="confirmed"?"Завершить событие":"Вернуть в планирование")+'</button>':'') +'</div></section><nav class="tabs"><button data-tab="overview" class="'+(tab==="overview"?"active":"")+'">Обзор</button><button data-tab="chat" class="'+(tab==="chat"?"active":"")+'">Обсуждение</button><button data-tab="polls" class="'+(tab==="polls"?"active":"")+'">Голосования</button><button data-tab="members" class="'+(tab==="members"?"active":"")+'">Участники</button></nav>'+body,"events");
 if(tab==="chat"){const log=$("#chat-log");if(log)log.scrollTop=log.scrollHeight;subscribeChat(e.id)}
}
function messageHtml(m){
 const mine=m.sender_id===session.user.id, deleted=!!m.deleted_at, reactions=m.message_reactions||[];
 const chips=["👍","❤️","😂","😮","😢"].map(emoji=>{const users=reactions.filter(r=>r.reaction===emoji);return users.length?'<button class="reaction-chip '+(users.some(r=>r.user_id===session.user.id)?'mine':'')+'" data-reaction-message="'+m.id+'" data-reaction-emoji="'+emoji+'">'+emoji+' '+users.length+'</button>':''}).join("");
 const controls=deleted?'<p class="message-deleted">Сообщение удалено</p>':'<p>'+esc(m.content)+'</p><div class="message-tools"><div class="message-reactions">'+chips+'</div><div class="message-actions"><button class="message-react-add" data-react-menu="'+m.id+'" aria-label="Добавить реакцию">☺ +</button>'+(mine?'<button class="message-delete" data-delete-message="'+m.id+'">Удалить</button>':'')+'</div><div class="reaction-picker" id="reaction-picker-'+m.id+'" hidden>'+["👍","❤️","😂","😮","😢"].map(emoji=>'<button data-reaction-message="'+m.id+'" data-reaction-emoji="'+emoji+'">'+emoji+'</button>').join("")+'</div></div>';
 return '<div class="message" id="message-'+m.id+'">'+initialsAvatar(m.profiles?.display_name||"Участник")+'<div class="message-body"><div class="message-meta"><b>'+esc(m.profiles?.display_name||"Участник")+'</b><time>'+fmtTime(m.created_at)+'</time></div>'+controls+'</div></div>';
}
function subscribeChat(id){
 if(chatChannel)client.removeChannel(chatChannel);
 chatChannel=client.channel("event-chat-"+id)
  .on("postgres_changes",{event:"*",schema:"public",table:"messages",filter:"event_id=eq."+id},async()=>{if(tab==="chat")await renderEvent()})
  .on("postgres_changes",{event:"*",schema:"public",table:"message_reactions"},async()=>{if(tab==="chat")await renderEvent()})
  .subscribe();
}

async function pollsView(id){
 const {data:polls,error}=await client.from("polls").select("id,title,kind,status,created_by,multiple_choice,is_anonymous,results_visible_before_close,closes_at,poll_options(id,label,position)").eq("event_id",id).order("created_at",{ascending:false});
 if(error)throw error;
 if(!polls?.length)return empty("Голосований пока нет","Добавьте вопрос, чтобы выбрать дату, место, бюджет или формат.",'<button class="btn btn-primary" data-action="new-poll">Создать голосование</button>');
 const {data:votes,error:ve}=await client.from("poll_votes").select("poll_id,option_id,user_id").in("poll_id",polls.map(p=>p.id));
 if(ve)throw ve;
 const aggregates={};
 for(const p of polls){
  const ended=p.status!=="open"||(p.closes_at&&new Date(p.closes_at)<=new Date());
  if(p.is_anonymous&&(ended||p.results_visible_before_close)){
   const {data,error}=await client.rpc("get_poll_results",{p_poll_id:p.id});
   if(error)throw error;
   aggregates[p.id]=data||[];
  }
 }
 return '<div class="section-head"><h2>Все голосования</h2><button class="btn btn-primary" data-action="new-poll">'+icon("plus")+' Новое</button></div>'+polls.map(p=>{
  const pollVotes=(votes||[]).filter(v=>v.poll_id===p.id);
  const ended=p.status!=="open"||(p.closes_at&&new Date(p.closes_at)<=new Date());
  const canShowResults=p.is_anonymous?Boolean(aggregates[p.id]):(ended||p.results_visible_before_close);
  const total=p.is_anonymous?(aggregates[p.id]||[]).reduce((sum,x)=>sum+Number(x.vote_count||0),0):pollVotes.length;
  const options=(p.poll_options||[]).sort((a,b)=>a.position-b.position).map(o=>{
   const count=p.is_anonymous?Number((aggregates[p.id]||[]).find(x=>x.option_id===o.id)?.vote_count||0):pollVotes.filter(v=>v.option_id===o.id).length;
   const percent=total?Math.round(count/total*100):0;
   const selected=pollVotes.some(v=>v.option_id===o.id&&v.user_id===session.user.id);
   if(!canShowResults)return '<button class="poll-option" data-vote="'+p.id+'" data-option="'+o.id+'" '+(ended?'disabled':'')+'>'+esc(o.label)+(selected?' · Твой выбор':'')+'</button>';
   return '<div class="poll-result '+(selected?'selected':'')+'" style="padding:14px 0;border-bottom:1px solid rgba(140,140,170,.16)"><div class="poll-result-top" style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:8px"><span>'+esc(o.label)+(selected?' <small style="opacity:.7">Твой выбор</small>':'')+'</span><b style="font-variant-numeric:tabular-nums">'+percent+'%</b></div><div class="poll-result-track" style="height:8px;border-radius:99px;background:rgba(140,140,170,.18);overflow:hidden"><span style="display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#7667ed,#a58cff);width:'+percent+'%"></span></div><div class="poll-result-count" style="font-size:12px;opacity:.65;margin-top:6px">'+count+' '+(count===1?'голос':count>=2&&count<=4?'голоса':'голосов')+'</div>'+(canShowResults&&!ended?'<button class="poll-vote-again" data-vote="'+p.id+'" data-option="'+o.id+'" style="margin-top:7px">'+(selected?'Снять выбор':'Голосовать')+'</button>':'')+'</div>';
  }).join("");
  const note=canShowResults?'<p class="poll-total">'+(p.is_anonymous?'Анонимные результаты · ':'Всего голосов: ')+total+'</p>':'<p class="poll-total">Результаты появятся после закрытия голосования.</p>';
  const mayClose=p.created_by===session.user.id||(current.event_members||[]).some(m=>m.user_id===session.user.id&&m.role==="organizer"&&m.status==="joined");
  return '<div class="card panel" style="margin:12px 0"><div class="section-head" style="margin:0"><h3>'+esc(p.title)+'</h3><span class="status '+(!ended?"open":"done")+'">'+(!ended?"Открыто":"Закрыто")+'</span></div><p class="tiny muted">'+(p.closes_at?"Срок: "+new Date(p.closes_at).toLocaleString("ru-RU"):"Без срока")+(p.is_anonymous?" · Анонимное голосование":"")+'</p><div id="poll-'+p.id+'">'+(canShowResults?'<div class="poll-results">'+options+'</div>':'<div class="poll-options">'+options+'</div>')+note+'</div>'+(mayClose&&!ended?'<button class="btn btn-outline btn-sm" data-close-poll="'+p.id+'">Закрыть голосование</button>':'')+'</div>';
 }).join("");
}
async function inviteFlow(){
 const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,"0")).join("");
 const {error}=await client.from("invitations").insert({event_id:current.id,token_hash:hash,created_by:session.user.id,expires_at:new Date(Date.now()+7*86400000).toISOString(),max_uses:50});
 if(error)throw error;
 const url=location.origin+location.pathname+"?invite="+token;
 const f=modal("Ссылка-приглашение",'<p class="muted">Ссылка действует 7 дней. Её можно отправить участникам в любом мессенджере.</p><div class="field"><label>Ссылка на событие</label><input id="invite-url" readonly value="'+esc(url)+'"></div><p class="tiny">Каждый, у кого есть ссылка, сможет присоединиться. Не публикуй её в открытом доступе.</p>',"Скопировать ссылку");
 f.onsubmit=async ev=>{ev.preventDefault();await navigator.clipboard.writeText(url).then(()=>toast("Ссылка скопирована")).catch(()=>{$("#invite-url").select();toast("Выдели и скопируй ссылку")});$("#modal-wrap")?.remove()};
}
async function acceptInvite(token){
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,"0")).join("");
 const {data,error}=await client.rpc("accept_event_invitation",{p_token_hash:hash});
 if(error)throw error;
 history.replaceState(null,"",location.pathname+"#event="+encodeURIComponent(data));
 await loadEvents();await openEvent(data,false);
}
function planModal(){
 const p=Array.isArray(current.event_plans)?current.event_plans[0]:current.event_plans;
 const f=modal("План события",'<div class="field"><label>Дата</label><input type="date" name="date" value="'+(p?.event_date||"")+'"></div><div class="field"><label>Время</label><input type="time" name="time" value="'+(p?.start_time?.slice(0,5)||"")+'"></div><div class="field"><label>Место</label><input name="place" maxlength="180" value="'+esc(p?.place_name||"")+'" placeholder="Где встречаемся?"></div><div class="field"><label>Адрес</label><input name="address" maxlength="240" value="'+esc(p?.place_address||"")+'"></div><div class="field"><label>Бюджет на человека, ₽</label><input type="number" min="0" name="budget" value="'+(p?.budget_per_person??"")+'"></div>');
 f.onsubmit=async ev=>{ev.preventDefault();const d=new FormData(f);try{const {error}=await client.from("event_plans").upsert({event_id:current.id,event_date:d.get("date")||null,start_time:d.get("time")||null,place_name:String(d.get("place")||"").trim()||null,place_address:String(d.get("address")||"").trim()||null,budget_per_person:d.get("budget")?Number(d.get("budget")):null});if(error)throw error;$("#modal-wrap")?.remove();toast("План обновлён");await openEvent(current.id)}catch(e){toast(errorText(e))}};
}
function pollModal(){
 const f=modal("Новое голосование",'<div class="field"><label>Что нужно решить?</label><input name="title" maxlength="240" required placeholder="Например, когда встретимся?"></div><div class="field"><label>Тип</label><select name="kind"><option value="date">Дата</option><option value="time">Время</option><option value="place">Место</option><option value="budget">Бюджет</option><option value="format">Формат</option><option value="custom">Другое</option></select></div><div class="field"><label>Варианты ответа (каждый с новой строки)</label><textarea name="options" required placeholder="Пятница&#10;Суббота&#10;Воскресенье"></textarea></div><div class="field"><label>Закрыть голосование</label><input name="closes_at" type="datetime-local"></div><label class="small"><input type="checkbox" name="multiple" style="width:auto"> Можно выбрать несколько вариантов</label><label class="small"><input type="checkbox" name="anonymous" style="width:auto"> Анонимное голосование</label><label class="small"><input type="checkbox" name="results_before_close" checked style="width:auto"> Показывать результаты до закрытия</label>');
 f.onsubmit=async ev=>{ev.preventDefault();const d=new FormData(f),opts=String(d.get("options")).split("\n").map(x=>x.trim()).filter(Boolean);if(opts.length<2){toast("Добавь минимум два варианта");return}try{const {data,error}=await client.from("polls").insert({event_id:current.id,created_by:session.user.id,title:String(d.get("title")).trim(),kind:d.get("kind"),multiple_choice:d.has("multiple"),is_anonymous:d.has("anonymous"),results_visible_before_close:d.has("results_before_close"),closes_at:d.get("closes_at")?new Date(String(d.get("closes_at"))).toISOString():null}).select("id").single();if(error)throw error;const {error:oe}=await client.from("poll_options").insert(opts.slice(0,12).map((label,position)=>({poll_id:data.id,label,position})));if(oe)throw oe;$("#modal-wrap")?.remove();tab="polls";await renderEvent();toast("Голосование создано")}catch(e){toast(errorText(e))}};
}
async function vote(pollId,optionId){
 const requestKey=pollId+":"+optionId;
 if(votingRequests.has(requestKey))return;
 votingRequests.add(requestKey);
 try{
  const {data:p,error:pe}=await client.from("polls").select("id,status,multiple_choice,closes_at").eq("id",pollId).single();if(pe)throw pe;
  if(p.status!=="open"||(p.closes_at&&new Date(p.closes_at)<=new Date()))throw new Error("Голосование уже закрыто");
  const {data:mine,error:me}=await client.from("poll_votes").select("id,option_id").eq("poll_id",pollId).eq("user_id",session.user.id);if(me)throw me;
  const existing=mine?.find(v=>v.option_id===optionId);
  if(existing){
   const {error:de}=await client.from("poll_votes").delete().eq("id",existing.id);if(de)throw de;
   toast("Выбор снят");
  }else{
   if(!p.multiple_choice){
    const {error:de}=await client.from("poll_votes").delete().eq("poll_id",pollId).eq("user_id",session.user.id);if(de)throw de;
   }
   const {error}=await client.from("poll_votes").insert({poll_id:pollId,option_id:optionId,user_id:session.user.id});if(error)throw error;
   toast("Голос сохранён");
  }
  await renderEvent();
 }finally{votingRequests.delete(requestKey)}
}
async function routeInviteOrHome(){
 const token=new URLSearchParams(location.search).get("invite")||location.hash.match(/^#invite=([a-f0-9]{64})$/i)?.[1];
 if(token&&/^[a-f0-9]{64}$/i.test(token)){if(!session){authView("login");toast("Войди, чтобы принять приглашение");return}try{await acceptInvite(token)}catch(e){toast(errorText(e));dashboard()}return}
 const eventId=location.hash.match(/^#event=([a-f0-9-]{36})$/i)?.[1];
 if(eventId){if(!events.some(e=>e.id===eventId)){toast("У тебя нет доступа к этому событию. Открой приглашение, чтобы присоединиться.");dashboard();return}await openEvent(eventId,false);return}
 dashboard();
}
async function boot(){
 try{
  document.documentElement.dataset.theme="light";try{localStorage.removeItem("eventvote:theme")}catch{}
  const netbar=$("#netbar");const updateNetwork=()=>{if(netbar){netbar.hidden=navigator.onLine;netbar.textContent=navigator.onLine?"":"Нет соединения. Данные не синхронизируются, изменения могут не сохраниться."}};window.addEventListener("online",updateNetwork);window.addEventListener("offline",updateNetwork);updateNetwork();
  if("serviceWorker" in navigator){navigator.serviceWorker.register("./sw.js").catch(()=>{});}
  await window.EV_SUPABASE_READY;client=window.EV_SUPABASE;if(!client)throw new Error("Не удалось подключиться к базе данных.");
  const {data,error}=await client.auth.getSession();if(error)throw error;session=data.session;
  client.auth.onAuthStateChange((event,s)=>{
   session=s;
   if(event==="PASSWORD_RECOVERY"){recoveryMode=true;authView("new-password",s?.user?.email||"");return}
   if(event==="SIGNED_OUT"){
    appUserId=null;current=null;events=[];
    if(syncChannel){client.removeChannel(syncChannel);syncChannel=null}
    if(chatChannel){client.removeChannel(chatChannel);chatChannel=null}
    authView("login");return
   }
   if(event==="SIGNED_IN"&&s?.user?.id!==appUserId&&!recoveryMode){setTimeout(()=>startApp(),0)}
  });
  if(recoveryMode){authView("new-password",session?.user?.email||"");return}
  if(!session){authView("login");return}
  await startApp();
 }catch(e){
  console.error("EventVote boot failed",e);
  appErrorView(e);
 }
}
function appErrorView(error){
 const detail=errorText(error);
 const action=session?'<button class="btn btn-outline" type="button" data-action="logout">Выйти из аккаунта</button>':'<button class="btn btn-outline" type="button" data-action="show-login">К экрану входа</button>';
 root.innerHTML='<div class="loading"><section class="card panel" style="width:min(520px,calc(100% - 32px));padding:30px;text-align:center"><div class="eyebrow">СОЕДИНЕНИЕ С АККАУНТОМ</div><h2>Не удалось загрузить данные</h2><p class="muted">'+(session?'Твой аккаунт не удалён, а сохранённая сессия не сброшена. ':'Не удалось подключиться к сервису. ')+'Проверь подключение и повтори загрузку.</p><p class="tiny muted">'+esc(detail)+'</p><div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:20px"><button class="btn btn-primary" type="button" data-action="retry">Повторить загрузку</button>'+action+'</div></section></div>';
}
function startApp(){if(appStartPromise)return appStartPromise;appStartPromise=(async()=>{try{if(!session)return;if(appUserId===session.user.id&&document.querySelector("#root .app"))return;loading();await Promise.all([loadProfile(),loadEvents()]);appUserId=session.user.id;subscribeAppSync();await routeInviteOrHome()}catch(e){console.error("EventVote app startup failed",e);appErrorView(e)}})().finally(()=>{appStartPromise=null});return appStartPromise}
root.addEventListener("pointerdown",ev=>{const card=ev.target.closest("[data-event-card]");if(!card||ev.target.closest("[data-manage-event]"))return;clearTimeout(longPressTimer);longPressTimer=setTimeout(()=>{suppressCardClick=true;manageEvent(card.dataset.eventCard)},550)});
root.addEventListener("pointerup",()=>clearTimeout(longPressTimer));
root.addEventListener("pointerleave",()=>clearTimeout(longPressTimer));
root.addEventListener("pointercancel",()=>clearTimeout(longPressTimer));
root.addEventListener("keydown",async ev=>{
 if((ev.key==="Enter"||ev.key===" ")&&ev.target.matches("[data-event-card]")){
  ev.preventDefault();await openEvent(ev.target.dataset.eventCard);
 }
});
root.addEventListener("click",async ev=>{
 const card=ev.target.closest("[data-event-card]");
 if(card&&!ev.target.closest("button,a,input,select,textarea,[data-manage-event]")){
  if(suppressCardClick){suppressCardClick=false;return}
  await openEvent(card.dataset.eventCard);return;
 }
 const b=ev.target.closest("button");if(!b)return;
 if(b.dataset.reactMenu){const picker=$("#reaction-picker-"+b.dataset.reactMenu);if(picker)picker.hidden=!picker.hidden;return}
 if(b.dataset.reactionMessage){try{const messageId=b.dataset.reactionMessage,emoji=b.dataset.reactionEmoji;const {data:existing,error:readError}=await client.from("message_reactions").select("message_id").eq("message_id",messageId).eq("user_id",session.user.id).eq("reaction",emoji).maybeSingle();if(readError)throw readError;const result=existing?await client.from("message_reactions").delete().eq("message_id",messageId).eq("user_id",session.user.id).eq("reaction",emoji):await client.from("message_reactions").insert({message_id:messageId,user_id:session.user.id,reaction:emoji});if(result.error)throw result.error;await renderEvent()}catch(e){toast(errorText(e))}return}
 if(b.dataset.deleteMessage){const messageId=b.dataset.deleteMessage;const f=modal("Удалить сообщение?",'<p>Сообщение исчезнет из обсуждения. Это действие нельзя отменить.</p>',"Удалить");f.querySelector('[type="submit"]').classList.add("btn-danger");f.onsubmit=async x=>{x.preventDefault();try{const {error}=await client.from("messages").update({deleted_at:new Date().toISOString()}).eq("id",messageId).eq("sender_id",session.user.id);if(error)throw error;$("#modal-wrap")?.remove();await renderEvent()}catch(e){toast(errorText(e))}};return}
 if(b.dataset.auth){authView(b.dataset.auth,pendingSignupEmail||"");return}
 if(b.dataset.action==="retry"){if(!client){location.reload();return}appUserId=null;current=null;await startApp();return}
 if(b.dataset.action==="show-login"){authView("login");return}
 if(b.hasAttribute("data-toggle-password")){const input=$("#auth-password");if(input){const show=input.type==="password";input.type=show?"text":"password";b.innerHTML=eyeIcon(show);b.setAttribute("aria-label",show?"Скрыть пароль":"Показать пароль");b.setAttribute("aria-pressed",String(show))}return}
 if(b.dataset.resend==="signup"){const email=pendingSignupEmail||$("#auth-form [name=email]")?.value;if(email){try{const {error}=await client.auth.resend({type:"signup",email});if(error)throw error;toast("Новый код отправлен.")}catch(e){toast(errorText(e))}}return}
 if(b.dataset.page){if(b.dataset.page==="home")dashboard();else if(b.dataset.page==="events"){eventFilter="active";eventsPage()}else if(b.dataset.page==="profile")profilePage();else if(b.dataset.page==="notifications")notificationsPage();else invitesPage();return}
 if(b.dataset.eventFilter){eventFilter=b.dataset.eventFilter;eventsPage();return}
 if(b.dataset.manageEvent){manageEvent(b.dataset.manageEvent);return}
 if(b.dataset.open){if(suppressCardClick){suppressCardClick=false;return}await openEvent(b.dataset.open);return}
 if(b.dataset.tab){tab=b.dataset.tab;await renderEvent();return}
 if(b.dataset.poll){tab="polls";await renderEvent();return}
 if(b.dataset.action==="create"){createModal();return}
 if(b.dataset.action==="edit-profile"){editProfileModal();return}
 if(b.dataset.action==="security"){securityModal();return}
 if(b.dataset.action==="legal"){legalPage();return}
 if(b.dataset.action==="theme"){document.documentElement.dataset.theme="light";try{localStorage.removeItem("eventvote:theme")}catch{}return}
 if(b.dataset.action==="delete-account"){deleteAccountConfirm();return}
 if(b.dataset.profile){await viewProfile(b.dataset.profile);return}
 if(b.dataset.action==="leave-event"){leaveEventConfirm();return}
 if(b.dataset.transferOrganizer){transferOrganizer(b.dataset.transferOrganizer,b.dataset.transferName||"участнику");return}
 if(b.dataset.action==="invite"){try{await inviteFlow()}catch(e){toast(errorText(e))}return}
 if(b.dataset.action==="edit-plan"){planModal();return}
 if(b.dataset.action==="share-event"){const url=location.origin+location.pathname+"#event="+encodeURIComponent(current.id);if(navigator.share){navigator.share({title:current.title,text:"Открой событие EventVote",url}).catch(()=>{})}else{navigator.clipboard.writeText(url).then(()=>toast("Ссылка скопирована")).catch(()=>toast(url))}return}
 if(b.dataset.action==="event-status"){try{const {error}=await client.rpc("set_event_status",{p_event_id:current.id,p_status:b.dataset.status});if(error)throw error;toast("Статус события обновлён");await openEvent(current.id,false);await loadEvents()}catch(e){toast(errorText(e))}return}
 if(b.dataset.closePoll){try{const {error}=await client.rpc("close_event_poll",{p_poll_id:b.dataset.closePoll});if(error)throw error;toast("Голосование закрыто");await renderEvent()}catch(e){toast(errorText(e))}return}
 if(b.dataset.action==="new-poll"){pollModal();return}
 if(b.dataset.action==="logout"){confirmLogout();return}
 if(b.dataset.action==="back-event"&&current){await renderEvent();return}
 if(b.dataset.action==="read-all"){try{const {error}=await client.from("notifications").update({read_at:new Date().toISOString()}).is("read_at",null);if(error)throw error;await notificationsPage()}catch(e){toast(errorText(e))}return}
 if(b.dataset.notification){const id=b.dataset.notification,eventId=b.dataset.event;try{const {error}=await client.from("notifications").update({read_at:new Date().toISOString()}).eq("id",id);if(error)throw error;if(eventId)await openEvent(eventId);else await notificationsPage()}catch(e){toast(errorText(e))}return}
 if(b.dataset.vote){try{await vote(b.dataset.vote,b.dataset.option)}catch(e){toast(errorText(e))}}
});
root.addEventListener("submit",async ev=>{
 if(ev.target.id==="auth-form"){
  ev.preventDefault();
  const f=ev.target,d=new FormData(f),mode=f.dataset.mode||"login",email=String(d.get("email")||"").trim();
  try{if(email)localStorage.setItem("eventvote:last-email",email)}catch{}
  try{
   setBusy(true);
   let r;
   if(mode==="signup"){
    const password=String(d.get("password")||"");
    if(password.length<12)throw new Error("Для нового аккаунта нужен пароль не короче 12 символов.");
    r=await client.auth.signUp({email,password,options:{data:{display_name:String(d.get("name")||"").trim()}}});
    if(r.error)throw r.error;
    if(r.data.session){
     await client.auth.signOut();
     session=null;
     authView("login",email);
     toast("Регистрация остановлена: на сервере нужно включить обязательное подтверждение почты (Confirm Email).");
     return;
    }
    if(r.data.user&&!r.data.user.identities?.length)throw new Error("Этот адрес уже зарегистрирован. Войди в аккаунт или восстанови пароль.");
    pendingSignupEmail=email;
    authView("verify",email);
    toast("Письмо для подтверждения отправлено.");
    return;
   }
   if(mode==="verify"){
    const token=String(d.get("token")||"").trim();
    r=await client.auth.verifyOtp({email,token,type:"signup"});
    if(r.error)throw r.error;
    session=r.data.session;pendingSignupEmail=null;recoveryMode=false;
    if(!session)throw new Error("Почта подтверждена, но сессию не удалось создать. Войди с почтой и паролем.");
    toast("Почта подтверждена. Аккаунт готов.");
    await startApp();
    return;
   }
   if(mode==="reset"){
    const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname+"#reset-password"});
    if(error)throw error;
    toast("Если аккаунт существует, письмо для восстановления отправлено.");
    authView("login",email);
    return;
   }
   if(mode==="new-password"){
    const password=String(d.get("password")||""),confirm=String(d.get("password_confirm")||"");
    if(password.length<12)throw new Error("Новый пароль должен содержать не менее 12 символов.");
    if(password!==confirm)throw new Error("Пароли не совпадают.");
    const {error}=await client.auth.updateUser({password});
    if(error)throw error;
    await client.auth.signOut();
    session=null;recoveryMode=false;
    history.replaceState(null,"",location.pathname);
    authView("login",email);
    toast("Пароль изменён. Теперь войди с новым паролем.");
    return;
   }
   r=await client.auth.signInWithPassword({email,password:String(d.get("password")||"")});
   if(r.error)throw r.error;
   session=r.data.session;
   if(!session)throw new Error("Не удалось создать сессию. Попробуй войти ещё раз.");
   if(!session.user.email_confirmed_at){
    pendingSignupEmail=email;
    authView("verify",email);
    toast("Сначала подтверди адрес почты.");
    return;
   }
   await startApp();
  }catch(e){
   if(mode==="login"&&/email not confirmed/i.test(String(e?.message||""))){
    pendingSignupEmail=email;authView("verify",email);toast("Сначала подтверди адрес почты.");
   }else toast(errorText(e));
  }finally{setBusy(false)}
 }
 if(ev.target.id==="chat-form"){ev.preventDefault();const f=ev.target,d=new FormData(f),content=String(d.get("content")||"").trim();if(!content)return;const {error}=await client.from("messages").insert({event_id:current.id,sender_id:session.user.id,content});if(error){toast(errorText(error));return}f.reset();const {data}=await client.from("messages").select("id,content,sender_id,created_at,deleted_at,profiles!messages_sender_id_fkey(display_name),message_reactions(reaction,user_id)").eq("event_id",current.id).order("created_at",{ascending:false}).limit(1).single();const log=$("#chat-log");if(log&&data){log.insertAdjacentHTML("beforeend",messageHtml(data));log.scrollTop=log.scrollHeight}}
});

async function viewProfile(userId){
 if(userId===session.user.id){profilePage();return}
 try{const {data,error}=await client.from("profiles").select("id,username,display_name,avatar_url,bio,created_at").eq("id",userId).single();if(error)throw error;const avatar=data.avatar_url?'<img class="profile-avatar-img" src="'+esc(data.avatar_url)+'" alt="">':esc(initials(data.display_name));
 const back='<button class="text-btn" data-action="back-event">← Вернуться к событию</button>';
 shell(back+'<div class="eyebrow">УЧАСТНИК EVENTVOTE</div><div class="page-head"><div><h1>Профиль</h1><p>Информация об участнике.</p></div></div><section class="card panel profile-card"><div class="profile-identity"><div class="profile-avatar">'+avatar+'</div><div><h2>'+esc(data.display_name||"Пользователь")+'</h2><p>'+esc(data.username?'@'+data.username:'')+'</p></div></div>'+(data.bio?'<p class="profile-bio">'+esc(data.bio)+'</p>':'<p class="profile-bio muted">Пользователь пока ничего не рассказал о себе.</p>')+'</section>',"events");
 }catch(e){toast(errorText(e))}
}
function memberManageRow(m,canTransfer){
 const name=m.profiles?.display_name||"Участник";
 return '<div class="member-manage-row"><button class="member-row member-profile-link" data-profile="'+m.user_id+'">'+initialsAvatar(name)+'<span><b>'+esc(name)+'</b><small>'+(m.role==="organizer"?"Организатор":"Участник")+'</small></span><span class="member-open">Профиль '+icon("arrow")+'</span></button>'+(canTransfer&&m.role==="member"&&m.status==="joined"&&m.user_id!==session.user.id?'<button class="btn btn-outline transfer-role-btn" data-transfer-organizer="'+m.user_id+'" data-transfer-name="'+esc(name)+'">Передать права</button>':'')+'</div>';
}
function transferOrganizer(userId,name){
 const f=modal("Передать права организатора?",'<p>Организатором события станет <b>'+esc(name)+'</b>. Ты останешься участником и сможешь покинуть событие позже.</p><div class="notice">Это действие нельзя отменить автоматически. Новый организатор сможет управлять участниками и настройками события.</div>',"Передать права");
 f.onsubmit=async ev=>{ev.preventDefault();if(busy)return;setBusy(true);try{const {error}=await client.rpc("transfer_event_organizer",{p_event_id:current.id,p_new_organizer_id:userId});if(error)throw error;$("#modal-wrap")?.remove();toast("Права организатора переданы.");await renderEvent()}catch(e){toast(errorText(e))}finally{setBusy(false)}};
}
function leaveEventConfirm(){
 const me=(current?.event_members||[]).find(m=>m.user_id===session.user.id&&m.status==="joined");
 if(!me||me.role==="organizer"){toast("Организатору нужно сначала передать управление событием.");return}
 const f=modal("Покинуть событие?",'<p>Ты больше не будешь видеть чат, голосования и обновления этой группы. По ссылке-приглашению можно будет присоединиться снова.</p>',"Покинуть");
 f.querySelector('[type="submit"]').classList.add("btn-danger");
 f.onsubmit=async ev=>{ev.preventDefault();try{const {error}=await client.from("event_members").update({status:"left"}).eq("event_id",current.id).eq("user_id",session.user.id);if(error)throw error;$("#modal-wrap")?.remove();const id=current.id;current=null;await loadEvents();toast("Ты покинул событие.");eventsPage()}catch(e){toast(errorText(e))}};
}
function profilePage(){
 const avatar=profile?.avatar_url?'<img class="profile-avatar-img" src="'+esc(profile.avatar_url)+'" alt="">':esc(initials(profile?.display_name||""));
 shell('<div class="eyebrow">АККАУНТ</div><div class="page-head"><div><h1>Профиль</h1><p>Твои данные и настройки аккаунта.</p></div><button class="btn btn-primary" data-action="edit-profile">Редактировать профиль</button></div><section class="card panel profile-card"><div class="profile-identity"><div class="profile-avatar">'+avatar+'</div><div><h2>'+esc(profile?.display_name||"Пользователь")+'</h2><p>'+esc(profile?.username?'@'+profile.username:'Имя пользователя не задано')+'</p><small>'+esc(session.user.email)+'</small></div></div>'+(profile?.bio?'<p class="profile-bio">'+esc(profile.bio)+'</p>':'<p class="profile-bio muted">Расскажи немного о себе, чтобы участникам было проще тебя узнать.</p>')+'<div class="profile-actions"><button class="btn btn-outline" data-action="edit-profile">Изменить данные</button><button class="btn btn-outline" data-action="security">Настройки безопасности</button><button class="btn btn-danger" data-action="delete-account">Удалить аккаунт</button><button class="btn btn-outline" data-action="legal">Правила и конфиденциальность</button><button class="btn btn-outline" data-action="logout">Выйти из аккаунта</button></div></section>',"profile")
}
function editProfileModal(){
 const f=modal("Редактировать профиль",'<div class="field"><label>Имя</label><input name="display_name" maxlength="60" required value="'+esc(profile?.display_name||"")+'" placeholder="Как тебя показывать в событиях?"></div><div class="field"><label>Имя пользователя</label><input name="username" maxlength="24" pattern="[A-Za-z0-9_]{3,24}" value="'+esc(profile?.username||"")+'" placeholder="username"><small class="muted">3–24 символа: латинские буквы, цифры и подчёркивание.</small></div><div class="field"><label>О себе</label><textarea name="bio" maxlength="240" placeholder="Коротко о себе">'+esc(profile?.bio||"")+'</textarea></div><div class="field"><label>Ссылка на фото профиля</label><input name="avatar_url" type="url" maxlength="500" value="'+esc(profile?.avatar_url||"")+'" placeholder="https://..."></div><div class="field"><label>Электронная почта</label><input value="'+esc(session.user.email||"")+'" disabled><small class="muted">Почту можно изменить отдельно в настройках безопасности.</small></div>');
 f.onsubmit=async ev=>{ev.preventDefault();if(busy)return;const d=new FormData(f),display_name=String(d.get("display_name")||"").trim(),raw=String(d.get("username")||"").trim(),username=raw?raw.toLowerCase():null,bio=String(d.get("bio")||"").trim()||null,avatar_url=String(d.get("avatar_url")||"").trim()||null;if(display_name.length<2){toast("Имя должно содержать хотя бы 2 символа.");return}if(username&&!/^[a-z0-9_]{3,24}$/.test(username)){toast("Проверь имя пользователя.");return}if(avatar_url){try{const u=new URL(avatar_url);if(!["http:","https:"].includes(u.protocol))throw new Error()}catch{toast("Укажи корректную ссылку на изображение.");return}}setBusy(true);try{const {data,error}=await client.from("profiles").update({display_name,username,bio,avatar_url,updated_at:new Date().toISOString()}).eq("id",session.user.id).select("id,username,display_name,avatar_url,bio").single();if(error){if(error.code==="23505")throw new Error("Это имя пользователя уже занято.");throw error}profile=data;$("#modal-wrap")?.remove();toast("Профиль обновлён.");profilePage()}catch(e){toast(errorText(e))}finally{setBusy(false)}};
}


function legalPage(){
 shell('<div class="eyebrow">ПРАВОВАЯ ИНФОРМАЦИЯ</div><div class="page-head"><div><h1>Документы EventVote</h1><p>Условия использования и политика конфиденциальности.</p></div></div><section class="card panel"><h2>Условия использования</h2><p>EventVote помогает создавать мероприятия, приглашать участников, обсуждать детали и голосовать за общий план.</p><p>Пользователи обязуются не нарушать права других участников, не публиковать незаконный контент и не пытаться получить доступ к чужим событиям.</p><p>Организаторы управляют мероприятиями, приглашениями и общим планом. Участники могут обсуждать детали, голосовать и покидать событие.</p><p>Сервис предоставляется по мере доступности. Оператор может ограничивать доступ при злоупотреблениях и угрозах безопасности.</p><p><b>Оператор:</b> [указать юридическое имя ответственного оператора]</p><p><b>Контакт:</b> [указать рабочую почту поддержки]</p><p>Этот документ является черновиком и должен быть заполнен и проверен до публичного запуска.</p></section><section class="card panel"><h2>Политика конфиденциальности</h2><p>EventVote обрабатывает email, имя профиля, события, список участников, приглашения, сообщения, реакции, голосования и уведомления для работы сервиса, защиты аккаунтов и поддержки пользователей.</p><p>Содержимое событий доступно их участникам. Инфраструктурные поставщики могут обрабатывать технические данные в рамках предоставления хостинга и авторизации.</p><p>Пользователь может изменить данные профиля, подтвердить новый email, восстановить пароль, покинуть событие или запросить удаление аккаунта.</p><p>Данные хранятся пока необходимы для работы сервиса и могут временно оставаться в резервных копиях в соответствии с настройками провайдеров.</p><p>Запросы по персональным данным: [указать почту оператора].</p><p><b>Оператор:</b> [указать юридическое имя]</p><p><b>Дата обновления:</b> [указать дату]</p><p>Это шаблон, а не юридически проверенная политика. Не публикуй его с незаполненными реквизитами.</p></section>',"profile");
}
function securityModal(){
 const f=modal("Настройки безопасности",'<div class="field"><label>Текущая почта</label><input value="'+esc(session.user.email||"")+'" disabled></div><div class="field"><label>Новая почта</label><input type="email" name="new_email" placeholder="new@example.com"></div><div class="field"><label>Текущий пароль</label><input type="password" name="current_password" required autocomplete="current-password"></div><p class="tiny muted">Новая почта станет активной после подтверждения письмом. Для смены пароля введи его дважды.</p><div class="field"><label>Новый пароль (необязательно)</label><input type="password" name="new_password" minlength="12" autocomplete="new-password" placeholder="Не менее 12 символов"></div><div class="field"><label>Повтори новый пароль</label><input type="password" name="confirm_new_password" minlength="12" autocomplete="new-password" placeholder="Повтори новый пароль"></div>');
 f.onsubmit=async ev=>{
  ev.preventDefault();const d=new FormData(f),cur=String(d.get("current_password")||""),email=String(d.get("new_email")||"").trim(),pass=String(d.get("new_password")||""),confirm=String(d.get("confirm_new_password")||"");
  if(email&&pass){toast("Сначала измени один параметр, затем повтори для второго.");return}
  if(!email&&!pass){toast("Укажи новую почту или новый пароль.");return}
  if(pass&&pass.length<12){toast("Новый пароль должен содержать не менее 12 символов.");return}
  if(pass&&pass!==confirm){toast("Новые пароли не совпадают.");return}
  try{
   const {error:re}=await client.auth.signInWithPassword({email:session.user.email,password:cur});
   if(re)throw new Error("Текущий пароль не подходит.");
   if(email){const {error}=await client.auth.updateUser({email});if(error)throw error;toast("Письмо подтверждения новой почты отправлено.")}
   if(pass){const {error}=await client.auth.updateUser({password:pass});if(error)throw error;toast("Пароль изменён.")}
   $("#modal-wrap")?.remove()
  }catch(e){toast(errorText(e))}
 };
}
function deleteAccountConfirm(){
 const f=modal("Удалить аккаунт?",'<p>Это действие удалит аккаунт и персональные данные. Введите пароль для подтверждения.</p><div class="field"><label>Пароль</label><input name="password" type="password" required autocomplete="current-password"></div><label class="small"><input type="checkbox" name="confirm" required style="width:auto"> Я понимаю, что удаление необратимо.</label>',"Удалить навсегда");
 f.querySelector('[type="submit"]').classList.add("btn-danger");
 f.onsubmit=async ev=>{ev.preventDefault();const d=new FormData(f);try{const {error:re}=await client.auth.signInWithPassword({email:session.user.email,password:String(d.get("password")||"")});if(re)throw new Error("Пароль не подходит.");const response=await fetch("/api/delete-account",{method:"POST",headers:{Authorization:"Bearer "+session.access_token}});const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.detail||result.error||"Не удалось удалить аккаунт.");await client.auth.signOut();session=null;$("#modal-wrap")?.remove();authView("signup");toast("Аккаунт удалён.")}catch(e){toast("Удаление не выполнено: "+errorText(e))}};
}

async function notificationsPage(){
 try{const {data,error}=await client.from("notifications").select("id,event_id,kind,title,body,read_at,created_at").order("created_at",{ascending:false}).limit(50);if(error)throw error;
 const rows=data||[];shell('<div class="eyebrow">АКТИВНОСТЬ</div><div class="page-head"><div><h1>Уведомления</h1><p>Важные обновления по твоим событиям.</p></div>'+(rows.some(n=>!n.read_at)?'<button class="btn btn-outline" data-action="read-all">Отметить всё прочитанным</button>':'')+'</div>'+(rows.length?'<section class="card panel notification-list">'+rows.map(n=>'<button class="notification-row '+(!n.read_at?'unread':'')+'" data-notification="'+n.id+'" data-event="'+(n.event_id||'')+'"><span class="notification-dot"></span><span class="notification-copy"><b>'+esc(n.title)+'</b><small>'+esc(n.body||'')+'</small><time>'+new Date(n.created_at).toLocaleString('ru-RU')+'</time></span></button>').join('')+'</section>':empty("Пока тихо","Здесь появятся обновления по приглашениям и событиям.")),"notifications");
 }catch(e){toast(errorText(e))}
}
function invitesPage(){shell('<div class="eyebrow">ПРИГЛАШЕНИЯ</div><div class="page-head"><div><h1>Приглашения</h1><p>Открывай ссылку, которую тебе отправили, чтобы присоединиться к событию.</p></div></div>'+empty("Ждём приглашений","Когда тебе отправят ссылку EventVote, открой её в этом браузере после входа в аккаунт.") ,"invites")}
boot();
