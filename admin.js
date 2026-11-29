const toast=document.getElementById('toast');
const client=window.supabase?.createClient(window.MOTOMAX_SUPABASE_URL,window.MOTOMAX_SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
function notify(m){toast.textContent=m;toast.classList.add('show');clearTimeout(notify.timer);notify.timer=setTimeout(()=>toast.classList.remove('show'),3500)}
function statusText(s){return ({new:'Yeni',assigned:'Kurye atandı',picked_up:'Kurye aldı',delivered:'Teslim edildi',cancelled:'İptal'})[s]||s}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
let adminMap=null, presenceMarkers={};
async function guard(){if(!client){location.href='index.html';return null}const {data:{session},error:se}=await client.auth.getSession();if(se){notify(se.message);return null}if(!session){location.href='index.html';return null}const {data:p,error}=await client.from('profiles').select('full_name,role,status').eq('id',session.user.id).single();if(error){notify(error.message);return null}if(!p||p.role!=='admin'||p.status!=='approved'){await client.auth.signOut();location.href='index.html';return null}document.getElementById('admin-name').textContent=p.full_name||'Yönetici';return session}

async function loadBreakRequests(){const box=document.getElementById('break-request-list');const {data,error}=await client.from('courier_break_requests').select('id,courier_id,duration_minutes,requested_at,status').eq('status','pending').order('requested_at',{ascending:true});if(error){box.innerHTML='<p>Mola sistemi veritabanı kurulumu gerekli. Supabase SQL dosyasını çalıştırın. ('+esc(error.message)+')</p>';return;}const ids=[...new Set((data||[]).map(x=>x.courier_id))];let profiles=[];if(ids.length){const r=await client.from('profiles').select('id,full_name,phone').in('id',ids);if(r.error)throw r.error;profiles=r.data||[]}const names=Object.fromEntries(profiles.map(p=>[p.id,p]));box.innerHTML=data?.length?data.map(r=>{const p=names[r.courier_id]||{};return '<article class="application"><div class="applicant-info"><b>'+esc(p.full_name||'Kurye')+'</b><span>'+r.duration_minutes+' dakika mola talebi · '+esc(p.phone||'')+'</span><small>'+new Date(r.requested_at).toLocaleString('tr-TR')+'</small></div><div class="app-actions"><button class="approve" data-break-review="approved" data-break-id="'+r.id+'">Onayla</button><button class="reject" data-break-review="rejected" data-break-id="'+r.id+'">Reddet</button></div></article>'}).join(''):'<p>Bekleyen mola talebi yok.</p>'}
document.getElementById('break-request-list').addEventListener('click',async e=>{const b=e.target.closest('[data-break-review]');if(!b)return;b.disabled=true;const {error}=await client.rpc('admin_review_break_request',{p_request_id:b.dataset.breakId,p_decision:b.dataset.breakReview});if(error){notify(error.message);b.disabled=false;return}notify(b.dataset.breakReview==='approved'?'Mola talebi onaylandı.':'Mola talebi reddedildi.');await loadBreakRequests()});
document.getElementById('refresh-breaks').addEventListener('click',()=>loadBreakRequests().catch(e=>notify(e.message)));
async function load(){
 const {data:pending,error:e1}=await client.from('profiles').select('id,full_name,phone,role,created_at').eq('status','pending').order('created_at');if(e1)throw e1;
 const {data:couriers,error:e2}=await client.from('profiles').select('id,full_name,phone').eq('role','courier').eq('status','approved');if(e2)throw e2;
 const {data:orders,error:e3}=await client.from('orders').select('id,order_number,customer_name,pickup_address,delivery_address,status,courier_id,created_at').order('created_at',{ascending:false}).limit(100);if(e3)throw e3;
 document.getElementById('pending-count').textContent=pending.length;document.getElementById('courier-count').textContent=couriers.length;document.getElementById('new-order-count').textContent=orders.filter(o=>o.status==='new').length;document.getElementById('delivered-count').textContent=orders.filter(o=>o.status==='delivered').length;
 document.getElementById('application-list').innerHTML=pending.length?pending.map(p=>'<article class="application"><div class="applicant-icon">'+(p.role==='courier'?'K':'İ')+'</div><div class="applicant-info"><b>'+esc(p.full_name)+'</b><span>'+(p.role==='courier'?'Kurye':'İşletme')+' · '+esc(p.phone)+'</span></div><div class="app-actions"><button class="approve" data-review="approved" data-id="'+p.id+'">Onayla</button><button class="reject" data-review="rejected" data-id="'+p.id+'">Reddet</button></div></article>').join(''):'<p>Bekleyen başvuru bulunmuyor.</p>';
 const fresh=orders.filter(o=>o.status==='new');document.getElementById('assignment-list').innerHTML=fresh.length?fresh.map(o=>'<article class="application"><div class="applicant-info"><b>#MX-'+o.order_number+' · '+esc(o.customer_name)+'</b><span>Alış: '+esc(o.pickup_address)+'</span><small>Teslimat: '+esc(o.delivery_address)+'</small></div><div class="app-actions"><select id="courier-'+o.id+'"><option value="">Kurye seçin</option>'+couriers.map(c=>'<option value="'+c.id+'">'+esc(c.full_name)+' · '+esc(c.phone)+'</option>').join('')+'</select><button class="approve" data-assign="'+o.id+'">Ata</button></div></article>').join(''):'<p>Kurye atanmayı bekleyen sipariş yok.</p>';
 document.getElementById('all-orders').innerHTML=orders.length?orders.map(o=>'<div class="order-row"><span class="order-number">#MX-'+o.order_number+'</span><span>'+esc(o.customer_name)+' · '+esc(o.delivery_address)+'</span><b class="status">'+statusText(o.status)+'</b></div>').join(''):'<p>Henüz sipariş bulunmuyor.</p>';
}
async function loadDispatch(){const {data,error}=await client.from('dispatch_settings').select('mode').eq('id',1).single();if(error)throw error;document.getElementById('dispatch-mode').value=data.mode;document.getElementById('dispatch-mode-status').textContent='Aktif mod: '+({manual:'Manuel atama',auto:'Otomatik en yakın kurye',pool:'Kurye havuzu'}[data.mode]);}
async function loadPresence(){
 const box=document.getElementById('courier-presence-list');
 box.innerHTML='<p>Kurye konumları yükleniyor…</p>';
 try{
  const [presenceResult,profileResult]=await Promise.all([
   client.from('courier_presence').select('courier_id,is_online,latitude,longitude,battery_percent,updated_at,admin_blocked'),
   client.from('profiles').select('id,full_name,phone').eq('role','courier').eq('status','approved')
  ]);
  let presenceData=presenceResult.data||[];
  let hasAdminBlocked=true;
  if(presenceResult.error){
   const msg=String(presenceResult.error.message||'');
   if(/admin_blocked|column .* does not exist|schema cache/i.test(msg)){
    const retry=await client.from('courier_presence').select('courier_id,is_online,latitude,longitude,battery_percent,updated_at');
    if(retry.error)throw retry.error;
    presenceData=(retry.data||[]).map(x=>({...x,admin_blocked:false}));
    hasAdminBlocked=false;
   }else throw presenceResult.error;
  }
  if(profileResult.error)throw profileResult.error;
  let breaks=[];
  try{
   const br=await client.from('courier_break_requests').select('courier_id,duration_minutes,expires_at').eq('status','approved').gt('expires_at',new Date().toISOString());
   if(!br.error)breaks=br.data||[];
  }catch{}
  const breakMap=Object.fromEntries(breaks.map(x=>[x.courier_id,x]));
  const presenceById=Object.fromEntries(presenceData.map(x=>[x.courier_id,x]));
  const profiles=profileResult.data||[];
  const names=Object.fromEntries(profiles.map(p=>[p.id,p]));
  const rows=profiles.map(p=>presenceById[p.id]||{courier_id:p.id,is_online:false,admin_blocked:false,latitude:null,longitude:null,battery_percent:null,updated_at:null});
  box.innerHTML=rows.length?rows.map(c=>{
   const p=names[c.courier_id]||{};
   const allowed=!c.admin_blocked;
   const fresh=c.updated_at&&Date.now()-new Date(c.updated_at).getTime()<120000;
   const online=!!c.is_online&&!!fresh&&allowed;
   const br=breakMap[c.courier_id];
   const state=br?'☕ Molada ('+Math.max(1,Math.ceil((new Date(br.expires_at)-Date.now())/60000))+' dk kaldı)':(!allowed?'⛔ Yönetici tarafından pasife alındı':(online?'🟢 Çevrimiçi':'🟡 Çevrimdışı'));
   const updated=c.updated_at?new Date(c.updated_at).toLocaleTimeString('tr-TR'):'Henüz konum göndermedi';
   return '<div class="application"><div class="applicant-info"><b>'+esc(p.full_name||'Kurye')+'</b><span>'+state+' · Pil: '+(c.battery_percent==null?'Bilgi yok':'%'+c.battery_percent)+'</span><small>Son güncelleme: '+updated+'</small></div><div class="app-actions"><button type="button" class="'+(online?'reject':'approve')+'" data-presence-id="'+c.courier_id+'" data-presence-next="'+(!online)+'">'+(online?'Çevrimdışı yap':'Çevrimiçi yap')+'</button></div></div>';
  }).join(''):'<p>Onaylı kurye bulunmuyor.</p>';
  if(!hasAdminBlocked)box.insertAdjacentHTML('afterbegin','<p class="muted">Bilgi: admin_blocked veritabanı alanı henüz bulunamadı; liste geçici uyumluluk modunda gösteriliyor.</p>');
  if(!window.L)return;
  if(!adminMap){adminMap=L.map('courier-map').setView([37.9,41.1],12);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(adminMap)}
  Object.values(presenceMarkers).forEach(m=>adminMap.removeLayer(m));presenceMarkers={};
  const pts=[];
  for(const c of rows){
   if(c.is_online&&!c.admin_blocked&&c.updated_at&&Date.now()-new Date(c.updated_at).getTime()<120000&&c.latitude!=null&&c.longitude!=null){
    const p=names[c.courier_id]||{};
    const courierIcon=L.divIcon({className:'courier-motorcycle-marker',html:'<div style="width:38px;height:38px;border-radius:50%;background:#fff;border:3px solid #df3549;box-shadow:0 2px 8px #0003;display:flex;align-items:center;justify-content:center;font-size:23px;line-height:1">🏍️</div>',iconSize:[38,38],iconAnchor:[19,19]});
    const m=L.marker([c.latitude,c.longitude],{icon:courierIcon}).addTo(adminMap).bindPopup(esc(p.full_name||'Kurye')+(breakMap[c.courier_id]?' · Molada':'')+' · Pil '+(c.battery_percent==null?'bilinmiyor':'%'+c.battery_percent));
    presenceMarkers[c.courier_id]=m;pts.push([c.latitude,c.longitude]);
   }
  }
  if(pts.length)adminMap.fitBounds(pts,{padding:[25,25],maxZoom:15});
 }catch(error){
  const message=error?.message||String(error);
  box.innerHTML='<p style="color:#df3549">Kurye listesi yüklenemedi: '+esc(message)+'</p><button type="button" id="retry-courier-presence">Tekrar dene</button>';
  document.getElementById('retry-courier-presence')?.addEventListener('click',()=>loadPresence());
  notify('Kurye listesi yüklenemedi: '+message);
 }
}
document.getElementById('application-list').addEventListener('click',async e=>{const b=e.target.closest('[data-review]');if(!b)return;b.disabled=true;const {error}=await client.rpc('admin_review_application',{p_profile_id:b.dataset.id,p_decision:b.dataset.review});if(error){notify(error.message);b.disabled=false;return}notify('Başvuru kararı kaydedildi.');await load()});
document.getElementById('assignment-list').addEventListener('click',async e=>{const b=e.target.closest('[data-assign]');if(!b)return;const select=document.getElementById('courier-'+b.dataset.assign);if(!select.value){notify('Önce kurye seçin.');return}b.disabled=true;const {error}=await client.rpc('admin_assign_courier',{p_order_id:b.dataset.assign,p_courier_id:select.value});if(error){notify(error.message);b.disabled=false;return}notify('Kurye siparişe atandı.');await load()});
document.getElementById('save-dispatch-mode').addEventListener('click',async()=>{const mode=document.getElementById('dispatch-mode').value;const {error}=await client.rpc('admin_set_dispatch_mode',{p_mode:mode});if(error){notify(error.message);return}notify('Dağıtım modu kaydedildi.');await loadDispatch()});
document.getElementById('courier-presence-list').addEventListener('click',async e=>{const b=e.target.closest('[data-presence-id]');if(!b)return;b.disabled=true;const {error}=await client.rpc('admin_set_courier_presence',{p_courier_id:b.dataset.presenceId,p_online:b.dataset.presenceNext==='true'});if(error){notify(error.message);b.disabled=false;return}notify(b.dataset.presenceNext==='true'?'Kurye çevrimiçi yapıldı.':'Kurye çevrimdışı yapıldı.');await loadPresence()});
document.getElementById('refresh-presence').addEventListener('click',()=>loadPresence().catch(e=>notify(e.message)));
document.getElementById('refresh').addEventListener('click',()=>load().then(()=>notify('Panel güncellendi.')).catch(e=>notify(e.message)));
document.getElementById('logout').addEventListener('click',async()=>{await client.auth.signOut();location.href='index.html'});
(async()=>{try{const s=await guard();if(s){await Promise.all([load(),loadDispatch(),loadPresence(),loadBreakRequests()]);client.channel('admin-live').on('postgres_changes',{event:'*',schema:'public',table:'orders'},()=>load().catch(e=>notify(e.message))) .on('postgres_changes',{event:'*',schema:'public',table:'courier_presence'},()=>loadPresence().catch(e=>notify(e.message))).on('postgres_changes',{event:'*',schema:'public',table:'courier_break_requests'},()=>loadBreakRequests().catch(e=>notify(e.message))).subscribe();setInterval(()=>{loadPresence().catch(()=>{});loadBreakRequests().catch(()=>{})},30000)}}catch(e){notify('Veriler yüklenemedi: '+e.message)}})();
function showFinance(){window.showFinanceOverview?.();window.openFinancePanel?.()}
document.getElementById('open-finance').addEventListener('click',()=>{document.querySelector('.admin-menu').removeAttribute('open');showFinance()});
document.getElementById('sidebar-finance')?.addEventListener('click',showFinance);
document.getElementById('sidebar-courier-payouts')?.addEventListener('click',()=>{
 document.querySelectorAll('.sidebar-nav button').forEach(b=>b.classList.toggle('active',b.id==='sidebar-courier-payouts'));
 window.openCourierPayouts?.();
});

document.getElementById('sidebar-business-accounts')?.addEventListener('click',()=>{
 document.querySelectorAll('.sidebar-nav button').forEach(b=>b.classList.toggle('active',b.id==='sidebar-business-accounts'));
 window.openBusinessAccounts?.();
});

/* Sol menü: aynı anda yalnızca seçilen yönetim bölümü gösterilir. */
(function(){
 const nav=document.querySelector('.sidebar-nav');
 const welcome=document.getElementById('overview');
 const metrics=document.querySelector('.metric-grid');
 const panels=['applications','dispatch','live-map','breaks','assignments','orders'].map(id=>document.getElementById(id)).filter(Boolean);
 function showPanel(id){
  const overview=id==='overview';
  if(welcome)welcome.hidden=!overview;
  if(metrics)metrics.hidden=!overview;
  panels.forEach(panel=>{panel.hidden=panel.id!==id});
  nav?.querySelectorAll('a[href^="#"]').forEach(link=>{
   const active=link.getAttribute('href')==='#'+id;
   link.classList.toggle('active',active);
   if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
  });
  if(id==='live-map'&&adminMap)setTimeout(()=>adminMap.invalidateSize(),120);
  if(id!=='overview')history.replaceState(null,'','#'+id);
  else history.replaceState(null,'',location.pathname+location.search);
 }
 nav?.addEventListener('click',event=>{
  const link=event.target.closest('a[href^="#"]');
  if(!link)return;
  event.preventDefault();
  const id=link.getAttribute('href').slice(1);
  if(id==='overview'||panels.some(panel=>panel.id===id))showPanel(id);
 });
 const initial=location.hash.slice(1);
 showPanel(panels.some(panel=>panel.id===initial)?initial:'overview');
})();

