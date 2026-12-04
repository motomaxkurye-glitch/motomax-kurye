const toast=document.getElementById('toast');
const client=window.supabase?.createClient(window.MOTOMAX_SUPABASE_URL,window.MOTOMAX_SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
function notify(m){toast.textContent=m;toast.classList.add('show');clearTimeout(notify.timer);notify.timer=setTimeout(()=>toast.classList.remove('show'),3500)}
function statusText(s){return ({new:'Yeni',assigned:'Kurye atandı',picked_up:'Kurye aldı',delivered:'Teslim edildi',cancelled:'İptal'})[s]||s}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
let businessPickerMap=null,businessPickerMarker=null;
function setBusinessPickerPoint(latlng){
 const lat=Number(latlng.lat),lng=Number(latlng.lng);
 document.getElementById('new-business-latitude').value=lat.toFixed(7);
 document.getElementById('new-business-longitude').value=lng.toFixed(7);
 if(!businessPickerMarker)businessPickerMarker=L.marker([lat,lng],{draggable:true}).addTo(businessPickerMap).on('dragend',e=>setBusinessPickerPoint(e.target.getLatLng()));
 else businessPickerMarker.setLatLng([lat,lng]);
 document.getElementById('new-business-map-status').textContent='Seçilen konum: '+lat.toFixed(5)+', '+lng.toFixed(5);
}
async function initNewBusinessMap(){
 const element=document.getElementById('new-business-map');
 if(!element)return;
 const ready=await ensureMotoMaxLeaflet();
 if(!ready){document.getElementById('new-business-map-status').textContent='Harita yüklenemedi. İnternet bağlantısını kontrol edip tekrar açın.';return}
 if(!businessPickerMap){
  businessPickerMap=L.map(element).setView([37.887,41.132],14);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(businessPickerMap);
  businessPickerMap.on('click',event=>setBusinessPickerPoint(event.latlng));
 }
 setTimeout(()=>businessPickerMap.invalidateSize(true),180);
}
let motoMaxLeafletPromise=null;
function ensureMotoMaxLeaflet(){
 if(window.L)return Promise.resolve(true);
 if(motoMaxLeafletPromise)return motoMaxLeafletPromise;
 motoMaxLeafletPromise=new Promise(resolve=>{
  const cssUrls=['https://unpkg.com/leaflet@1.9.4/dist/leaflet.css','https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css'];
  cssUrls.forEach((url,i)=>{const link=document.createElement('link');link.rel='stylesheet';link.href=url;link.onerror=()=>{if(i===0){const fallback=document.createElement('link');fallback.rel='stylesheet';fallback.href=cssUrls[1];document.head.appendChild(fallback)}};document.head.appendChild(link)});
  const urls=['https://unpkg.com/leaflet@1.9.4/dist/leaflet.js','https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js','https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js'];
  let index=0;
  const next=()=>{if(window.L){resolve(true);return}if(index>=urls.length){motoMaxLeafletPromise=null;resolve(false);return}
   const script=document.createElement('script');script.src=urls[index++];script.onload=()=>resolve(!!window.L);script.onerror=()=>{script.remove();next()};document.head.appendChild(script);
  };
  next();
 });
 return motoMaxLeafletPromise;
}

let adminMap=null, presenceMarkers={};
const integrationPlatformNames={yemeksepeti:'Yemeksepeti',trendyol_yemek:'Trendyol Yemek',getir_yemek:'Getir Yemek',migros_yemek:'Migros Yemek',pos_api:'POS / Özel API'};
const integrationStatusNames={requested:'Yeni talep',reviewing:'İnceleniyor',connected:'Bağlandı',rejected:'Ek bilgi gerekli'};
let integrationAdminRows=[];
async function loadAdminIntegrations(){const box=document.getElementById('integration-admin-list');box.textContent='Talepler yükleniyor…';const {data,error}=await client.from('business_integration_requests').select('id,business_id,platform,status,admin_note,created_at,updated_at').order('created_at',{ascending:false});if(error){box.innerHTML='<p>Entegrasyon verileri alınamadı. Supabase SQL kurulumunu kontrol edin: '+esc(error.message)+'</p>';return}integrationAdminRows=data||[];const ids=[...new Set(integrationAdminRows.map(x=>x.business_id))];let businesses=[];if(ids.length){const r=await client.from('businesses').select('id,business_name,address,profile_id').in('id',ids);if(r.error){box.textContent='İşletme bilgileri alınamadı: '+r.error.message;return}businesses=r.data||[]}const names=Object.fromEntries(businesses.map(x=>[x.id,x]));integrationAdminRows=integrationAdminRows.map(x=>({...x,business:names[x.business_id]||{}}));renderAdminIntegrations()}
function renderAdminIntegrations(){const counts={requested:0,reviewing:0,connected:0,rejected:0};integrationAdminRows.forEach(x=>counts[x.status]=(counts[x.status]||0)+1);document.getElementById('integration-admin-summary').innerHTML=Object.entries(integrationStatusNames).map(([k,v])=>'<article><span>'+v+'</span><b>'+counts[k]+'</b></article>').join('');const status=document.getElementById('integration-admin-filter').value,platform=document.getElementById('integration-platform-filter').value;const rows=integrationAdminRows.filter(x=>(status==='all'||x.status===status)&&(platform==='all'||x.platform===platform));const box=document.getElementById('integration-admin-list');box.innerHTML=rows.length?rows.map(x=>'<article class="integration-admin-row" data-integration-row="'+x.id+'"><div class="integration-admin-head"><div><b>'+esc(x.business.business_name||'İşletme')+'</b><small>'+esc(x.business.address||'')+'</small></div><span class="integration-admin-date">'+new Date(x.created_at).toLocaleString('tr-TR')+'</span></div><div class="integration-admin-meta"><strong>'+esc(integrationPlatformNames[x.platform]||x.platform)+'</strong><span class="integration-admin-status status-'+x.status+'">'+esc(integrationStatusNames[x.status]||x.status)+'</span></div><label>Talep durumu<select data-integration-status="'+x.id+'"><option value="requested" '+(x.status==='requested'?'selected':'')+'>Yeni talep</option><option value="reviewing" '+(x.status==='reviewing'?'selected':'')+'>İnceleniyor</option><option value="connected" '+(x.status==='connected'?'selected':'')+'>Bağlandı</option><option value="rejected" '+(x.status==='rejected'?'selected':'')+'>Ek bilgi gerekli</option></select></label><label>İşletmeye not<textarea data-integration-note="'+x.id+'" rows="2" maxlength="500" placeholder="Örn. API erişim bilgileri için bizimle iletişime geçin">'+esc(x.admin_note||'')+'</textarea></label><button type="button" class="approve" data-integration-save="'+x.id+'">Değişiklikleri kaydet</button></article>').join(''):'<p>Bu filtrelerde entegrasyon talebi bulunamadı.</p>'}
document.getElementById('integration-admin-list').addEventListener('click',async e=>{const b=e.target.closest('[data-integration-save]');if(!b)return;const id=b.dataset.integrationSave;const status=document.querySelector('[data-integration-status="'+id+'"]')?.value;const note=document.querySelector('[data-integration-note="'+id+'"]')?.value||'';b.disabled=true;b.textContent='Kaydediliyor…';const {error}=await client.from('business_integration_requests').update({status,admin_note:note,updated_at:new Date().toISOString()}).eq('id',id);if(error){notify('Kaydedilemedi: '+error.message);b.disabled=false;b.textContent='Değişiklikleri kaydet';return}notify('Entegrasyon talebi güncellendi.');await loadAdminIntegrations()});
document.getElementById('refresh-integrations')?.addEventListener('click',()=>loadAdminIntegrations().catch(e=>notify(e.message)));
document.getElementById('integration-admin-filter')?.addEventListener('change',renderAdminIntegrations);
document.getElementById('integration-platform-filter')?.addEventListener('change',renderAdminIntegrations);
async function guard(){if(!client){location.href='index.html';return null}const {data:{session},error:se}=await client.auth.getSession();if(se){notify(se.message);return null}if(!session){location.href='index.html';return null}const {data:p,error}=await client.from('profiles').select('full_name,role,status').eq('id',session.user.id).single();if(error){notify(error.message);return null}if(!p||p.role!=='admin'||p.status!=='approved'){await client.auth.signOut();location.href='index.html';return null}document.getElementById('admin-name').textContent=p.full_name||'Yönetici';return session}

async function loadBreakRequests(){const box=document.getElementById('break-request-list');const {data,error}=await client.from('courier_break_requests').select('id,courier_id,duration_minutes,requested_at,status').eq('status','pending').order('requested_at',{ascending:true});if(error){box.innerHTML='<p>Mola sistemi veritabanı kurulumu gerekli. Supabase SQL dosyasını çalıştırın. ('+esc(error.message)+')</p>';return;}const ids=[...new Set((data||[]).map(x=>x.courier_id))];let profiles=[];if(ids.length){const r=await client.from('profiles').select('id,full_name,phone').in('id',ids);if(r.error)throw r.error;profiles=r.data||[]}const names=Object.fromEntries(profiles.map(p=>[p.id,p]));box.innerHTML=data?.length?data.map(r=>{const p=names[r.courier_id]||{};return '<article class="application"><div class="applicant-info"><b>'+esc(p.full_name||'Kurye')+'</b><span>'+r.duration_minutes+' dakika mola talebi · '+esc(p.phone||'')+'</span><small>'+new Date(r.requested_at).toLocaleString('tr-TR')+'</small></div><div class="app-actions"><button class="approve" data-break-review="approved" data-break-id="'+r.id+'">Onayla</button><button class="reject" data-break-review="rejected" data-break-id="'+r.id+'">Reddet</button></div></article>'}).join(''):'<p>Bekleyen mola talebi yok.</p>'}
document.getElementById('break-request-list').addEventListener('click',async e=>{const b=e.target.closest('[data-break-review]');if(!b)return;b.disabled=true;const {error}=await client.rpc('admin_review_break_request',{p_request_id:b.dataset.breakId,p_decision:b.dataset.breakReview});if(error){notify(error.message);b.disabled=false;return}notify(b.dataset.breakReview==='approved'?'Mola talebi onaylandı.':'Mola talebi reddedildi.');await loadBreakRequests()});
document.getElementById('refresh-breaks').addEventListener('click',()=>loadBreakRequests().catch(e=>notify(e.message)));
async function load(){
 const {data:pending,error:e1}=await client.from('profiles').select('id,full_name,phone,role,created_at').eq('status','pending').order('created_at');if(e1)throw e1;
 const {data:couriers,error:e2}=await client.from('profiles').select('id,full_name,phone').eq('role','courier').eq('status','approved');if(e2)throw e2;
 const {data:orders,error:e3}=await client.from('orders').select('id,order_number,customer_name,pickup_address,delivery_address,status,courier_id,created_at').order('created_at',{ascending:false}).limit(100);if(e3)throw e3;
 document.getElementById('pending-count').textContent=pending.length;document.getElementById('courier-count').textContent=couriers.length;document.getElementById('new-order-count').textContent=orders.filter(o=>o.status==='new').length;const waiting=orders.filter(o=>o.status==='new'&&!o.courier_id).length;const queue=document.getElementById('dispatch-queue-count');if(queue)queue.textContent=waiting;document.getElementById('delivered-count').textContent=orders.filter(o=>o.status==='delivered').length;
 document.getElementById('application-list').innerHTML=pending.length?pending.map(p=>'<article class="application"><div class="applicant-icon">'+(p.role==='courier'?'K':'İ')+'</div><div class="applicant-info"><b>'+esc(p.full_name)+'</b><span>'+(p.role==='courier'?'Kurye':'İşletme')+' · '+esc(p.phone)+'</span></div><div class="app-actions"><button class="approve" data-review="approved" data-id="'+p.id+'">Onayla</button><button class="reject" data-review="rejected" data-id="'+p.id+'">Reddet</button></div></article>').join(''):'<p>Bekleyen başvuru bulunmuyor.</p>';
 const fresh=orders.filter(o=>o.status==='new');document.getElementById('assignment-list').innerHTML=fresh.length?fresh.map(o=>'<article class="application"><div class="applicant-info"><b>#MX-'+o.order_number+' · '+esc(o.customer_name)+'</b><span>Alış: '+esc(o.pickup_address)+'</span><small>Teslimat: '+esc(o.delivery_address)+'</small></div><div class="app-actions"><select id="courier-'+o.id+'"><option value="">Kurye seçin</option>'+couriers.map(c=>'<option value="'+c.id+'">'+esc(c.full_name)+' · '+esc(c.phone)+'</option>').join('')+'</select><button class="approve" data-assign="'+o.id+'">Ata</button></div></article>').join(''):'<p>Kurye atanmayı bekleyen sipariş yok.</p>';
 document.getElementById('all-orders').innerHTML=orders.slice(0,4).length?orders.slice(0,4).map(o=>'<div class="order-row"><span class="order-bike">🏍</span><span class="order-details"><b>#'+esc(o.order_number)+'</b><small>'+esc(o.delivery_address||o.customer_name||'Teslimat adresi yok')+'</small></span><time>'+new Date(o.created_at).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'})+'</time><b class="status status-'+esc(o.status)+'">'+statusText(o.status)+'</b></div>').join(''):'<p class="dashboard-empty-orders">Henüz sipariş bulunmuyor.</p>';
 const courierNames=new Map(couriers.map(c=>[c.id,c.full_name||'Kurye']));
 const activeOrders=orders.filter(o=>!['delivered','cancelled'].includes(String(o.status||'').toLowerCase()));
 const assignedOrders=activeOrders.filter(o=>!!o.courier_id);
 const unassignedOrders=activeOrders.filter(o=>!o.courier_id);
 const orderTime=o=>o.created_at?new Date(o.created_at).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'}):'';
 const orderCard=o=>'<article class="overview-order-row"><div class="overview-order-main"><b>#'+esc(o.order_number||o.id)+'</b><span>'+esc(o.customer_name||'Müşteri')+'</span><small>'+esc(o.delivery_address||'Teslimat adresi girilmemiş')+'</small><em>'+orderTime(o)+' · '+statusText(o.status)+'</em></div>'+(o.courier_id?'<div class="overview-order-courier"><small>Atanan kurye</small><b>🏍 '+esc(courierNames.get(o.courier_id)||'Kurye')+'</b></div>':'<div class="overview-order-assign"><select id="courier-'+o.id+'"><option value="">Kurye seçin</option>'+couriers.map(c=>'<option value="'+c.id+'">'+esc(c.full_name)+' · '+esc(c.phone)+'</option>').join('')+'</select><button class="approve" data-assign="'+o.id+'">Kurye Ata</button></div>')+'</article>';
 const assignedBox=document.getElementById('overview-assigned-orders'),unassignedBox=document.getElementById('overview-unassigned-orders');
 if(assignedBox)assignedBox.innerHTML=assignedOrders.length?assignedOrders.map(orderCard).join(''):'<p class="overview-empty">Kurye atanmış aktif sipariş yok.</p>';
 if(unassignedBox)unassignedBox.innerHTML=unassignedOrders.length?unassignedOrders.map(orderCard).join(''):'<p class="overview-empty">Kurye bekleyen sipariş yok.</p>';
 const assignedCount=document.getElementById('overview-assigned-count'),unassignedCount=document.getElementById('overview-unassigned-count');
 if(assignedCount)assignedCount.textContent=assignedOrders.length;
 if(unassignedCount)unassignedCount.textContent=unassignedOrders.length;
}

async function loadCourierChiefs(){
 const box=document.getElementById('courier-chief-list');if(!box)return;
 box.innerHTML='<p>Onaylı kuryeler yükleniyor…</p>';
 const {data,error}=await client.from('profiles').select('id,full_name,phone,is_courier_chief').eq('role','courier').eq('status','approved').order('full_name');
 if(error){box.innerHTML='<p>Kurye şefliği için Supabase SQL kurulumu gerekli. <code>supabase/courier-chief-management.sql</code> dosyasını çalıştırın. ('+esc(error.message)+')</p>';return}
 const couriers=data||[];
 box.innerHTML=couriers.length?couriers.map(p=>'<article class="application courier-chief-row"><div class="applicant-icon">♛</div><div class="applicant-info"><b>'+esc(p.full_name||'Kurye')+'</b><span>'+esc(p.phone||'')+(p.is_courier_chief?' · Şef kurye':'')+'</span></div><div class="app-actions"><button type="button" class="'+(p.is_courier_chief?'reject':'approve')+'" data-chief-id="'+p.id+'" data-chief-next="'+(!p.is_courier_chief)+'">'+(p.is_courier_chief?'Şefliği kaldır':'Şef yap')+'</button></div></article>').join(''):'<p>Onaylı kurye bulunmuyor.</p>';
}
document.getElementById('refresh-courier-chiefs')?.addEventListener('click',()=>loadCourierChiefs());
document.getElementById('courier-chief-list')?.addEventListener('click',async e=>{
 const b=e.target.closest('[data-chief-id]');if(!b)return;
 const next=b.dataset.chiefNext==='true';b.disabled=true;
 const {error}=await client.rpc('admin_set_courier_chief',{p_courier_id:b.dataset.chiefId,p_is_chief:next});
 if(error){notify('Şeflik kaydedilemedi: '+error.message);b.disabled=false;return}
 notify(next?'Kurye şef yapıldı.':'Kurye şefliği kaldırıldı.');
 await loadCourierChiefs();
});

async function loadCourierShifts(){
 const box=document.getElementById('admin-shift-list');if(!box)return;box.innerHTML='<p>Vardiyalar yükleniyor…</p>';
 const today=new Date();today.setHours(0,0,0,0);const tomorrow=new Date(today);tomorrow.setDate(tomorrow.getDate()+1);
 const [{data:shifts,error:e1},{data:profiles,error:e2}]=await Promise.all([
  client.from('courier_shifts').select('id,courier_id,started_at,ended_at').gte('started_at',today.toISOString()).lt('started_at',tomorrow.toISOString()).order('started_at',{ascending:false}).limit(1000),
  client.from('profiles').select('id,full_name,phone').eq('role','courier').eq('status','approved')
 ]);
 if(e1)throw e1;if(e2)throw e2;
 const names=new Map((profiles||[]).map(p=>[p.id,p])),rows=shifts||[],now=Date.now();
 const open=rows.filter(s=>!s.ended_at),closed=rows.filter(s=>s.ended_at);
 const total=rows.reduce((sum,s)=>sum+Math.max(0,(s.ended_at?new Date(s.ended_at).getTime():now)-new Date(s.started_at).getTime()),0);
 const fmt=ms=>Math.floor(ms/3600000)+' sa '+Math.floor(ms%3600000/60000)+' dk';
 document.getElementById('shift-open-count').textContent=open.length;
 document.getElementById('shift-completed-count').textContent=closed.length;
 document.getElementById('shift-total-hours').textContent=fmt(total);
 box.innerHTML=rows.length?'<div class="application-list">'+rows.map(s=>{const p=names.get(s.courier_id)||{};const ms=Math.max(0,(s.ended_at?new Date(s.ended_at).getTime():now)-new Date(s.started_at).getTime());return '<article class="application"><div class="applicant-icon">◷</div><div class="applicant-info"><b>'+esc(p.full_name||'Kurye')+'</b><span>'+(s.ended_at?'Tamamlandı':'🟢 Vardiya açık')+' · '+fmt(ms)+'</span><small>Başlangıç: '+new Date(s.started_at).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'})+(s.ended_at?' · Bitiş: '+new Date(s.ended_at).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'}):'')+(p.phone?' · '+esc(p.phone):'')+'</small></div></article>'}).join('')+'</div>':'<p>Bugün henüz vardiya kaydı bulunmuyor.</p>';
}
document.getElementById('refresh-shifts')?.addEventListener('click',()=>loadCourierShifts().catch(e=>notify('Vardiyalar yüklenemedi: '+e.message)));
async function loadCourierPerformance(){
 const box=document.getElementById('courier-performance-list'),period=document.getElementById('performance-period');
 if(!box)return;
 const days=Number(period?.value||30);
 box.innerHTML='<p>Kurye sıralaması hazırlanıyor…</p>';
 const since=new Date(Date.now()-days*24*60*60*1000).toISOString();
 const [{data:orders,error:e1},{data:couriers,error:e2},{data:presenceData,error:e3}]=await Promise.all([
  client.from('orders').select('courier_id,created_at,delivered_at').eq('status','delivered').not('courier_id','is',null).gte('delivered_at',since).order('delivered_at',{ascending:false}).limit(5000),
  client.from('profiles').select('id,full_name,phone').eq('role','courier').eq('status','approved').order('full_name'),
  client.from('courier_presence').select('courier_id,is_online,updated_at')
 ]);
 if(e1)throw e1;if(e2)throw e2;
 const rows=orders||[],presenceMap=new Map((!e3&&presenceData?presenceData:[]).map(p=>[p.courier_id,p]));
 const stats=new Map();
 for(const p of couriers||[])stats.set(p.id,{id:p.id,name:p.full_name||'Kurye',phone:p.phone||'',count:0,totalMinutes:0,timed:0,last:null});
 for(const o of rows){
  if(!o.courier_id)continue;
  if(!stats.has(o.courier_id))continue;
  const s=stats.get(o.courier_id);s.count++;
  if(o.delivered_at&&(!s.last||o.delivered_at>s.last))s.last=o.delivered_at;
  if(o.created_at&&o.delivered_at){const minutes=(new Date(o.delivered_at)-new Date(o.created_at))/60000;if(Number.isFinite(minutes)&&minutes>=0&&minutes<1440){s.totalMinutes+=minutes;s.timed++}}
 }
 const values=[...stats.values()];
 const timed=rows.filter(o=>o.created_at&&o.delivered_at).map(o=>(new Date(o.delivered_at)-new Date(o.created_at))/60000).filter(m=>Number.isFinite(m)&&m>=0&&m<1440);
 const avg=timed.length?timed.reduce((a,b)=>a+b,0)/timed.length:null;
 const active=values.filter(s=>s.count>0).length;
 document.getElementById('performance-deliveries').textContent=rows.length.toLocaleString('tr-TR');
 document.getElementById('performance-active-couriers').textContent=active.toLocaleString('tr-TR')+' / '+values.length;
 document.getElementById('performance-average-time').textContent=avg==null?'Veri yok':(avg<60?Math.round(avg)+' dk':Math.floor(avg/60)+' sa '+Math.round(avg%60)+' dk');
 values.sort((a,b)=>b.count-a.count||((a.timed?a.totalMinutes/a.timed:Infinity)-(b.timed?b.totalMinutes/b.timed:Infinity))||a.name.localeCompare(b.name,'tr'));
 const medals=['🥇','🥈','🥉'];
 const max=Math.max(1,...values.map(s=>s.count));
 const now=Date.now();
 const timeText=s=>s.timed?(s.totalMinutes/s.timed<60?Math.round(s.totalMinutes/s.timed)+' dk':Math.floor(s.totalMinutes/s.timed/60)+' sa '+Math.round(s.totalMinutes/s.timed%60)+' dk'):'Henüz süre verisi yok';
 const stateText=s=>{const p=presenceMap.get(s.id);return p?.is_online&&p.updated_at&&now-new Date(p.updated_at).getTime()<120000?'🟢 Çevrimiçi':'⚪ Çevrimdışı';};
 box.innerHTML=values.length?'<div class="performance-leaderboard">'+values.map((s,i)=>'<article class="performance-row"><div class="performance-rank">'+(medals[i]||('#'+(i+1)))+'</div><div class="performance-main"><div class="performance-heading"><b>'+esc(s.name)+'</b><span>'+stateText(s)+'</span></div><small>'+esc(s.phone)+' · Son teslimat: '+(s.last?new Date(s.last).toLocaleString('tr-TR'):'Bu dönemde teslimat yok')+'</small><div class="performance-bar"><span style="width:'+Math.round(s.count/max*100)+'%"></span></div><div class="performance-details"><b>'+s.count+' paket</b><span>Ortalama teslimat: '+timeText(s)+'</span></div></div></article>').join('')+'</div>':'<p>Onaylı kurye bulunmuyor.</p>';
}
document.getElementById('refresh-courier-performance')?.addEventListener('click',()=>loadCourierPerformance().catch(e=>{document.getElementById('courier-performance-list').textContent='Performans verileri yüklenemedi: '+e.message;notify('Performans verileri yüklenemedi: '+e.message)}));
document.getElementById('performance-period')?.addEventListener('change',()=>loadCourierPerformance().catch(e=>{document.getElementById('courier-performance-list').textContent='Performans verileri yüklenemedi: '+e.message;notify(e.message)}));

async function loadDispatch(){const {data,error}=await client.from('dispatch_settings').select('mode').eq('id',1).single();if(error)throw error;document.getElementById('dispatch-mode').value=data.mode;document.getElementById('dispatch-mode-status').textContent='Aktif mod: '+({manual:'Manuel atama',auto:'Otomatik en yakın kurye',pool:'Kurye havuzu'}[data.mode]);}

let densityMap=null,densityLayer=null,densityBaseLayer=null;
async function loadOrderDensity(){
 const status=document.getElementById('density-map-status'),countBox=document.getElementById('density-order-count');
 if(!status||!countBox)return;
 status.textContent='Harita hazırlanıyor…';
 const leafletReady=await ensureMotoMaxLeaflet();
 if(!leafletReady){status.textContent='Harita servisine bağlanılamadı. İnternet bağlantısını kontrol edip tekrar deneyin.';return}
 status.textContent='Sipariş yoğunluğu hesaplanıyor…';
 if(!densityMap){densityMap=L.map('order-density-map').setView([37.9,41.1],12);densityBaseLayer=L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(densityMap);setTimeout(()=>densityMap.invalidateSize(true),350)}
 const days=Number(document.getElementById('density-period')?.value||30);
 const kind=document.getElementById('density-kind')?.value||'delivery';
 const since=new Date(Date.now()-days*86400000).toISOString();
 const {data,error}=await client.from('orders').select('id,created_at,status,delivery_latitude,delivery_longitude,pickup_latitude,pickup_longitude').gte('created_at',since).neq('status','cancelled').order('created_at',{ascending:false}).limit(5000);
 if(error)throw error;
 const latKey=kind==='pickup'?'pickup_latitude':'delivery_latitude';
 const lngKey=kind==='pickup'?'pickup_longitude':'delivery_longitude';
 const valid=(data||[]).filter(o=>Number.isFinite(Number(o[latKey]))&&Number.isFinite(Number(o[lngKey]))&&o[latKey]!=null&&o[lngKey]!=null);
 const points=valid.map(o=>[Number(o[latKey]),Number(o[lngKey]),1]);
 const buckets=new Map();
 for(const p of points){const key=p[0].toFixed(3)+','+p[1].toFixed(3);buckets.set(key,(buckets.get(key)||0)+1)}
 const areas=[...buckets.entries()].sort((a,b)=>b[1]-a[1]);
 countBox.textContent=valid.length.toLocaleString('tr-TR');
 document.getElementById('density-area-count').textContent=areas.length.toLocaleString('tr-TR');
 document.getElementById('density-top-area').textContent=areas.length?areas[0][1]+' sipariş':'Veri yok';
 if(!window.L){status.textContent='Harita kütüphanesi yüklenemedi.';return}
 if(densityLayer){densityMap.removeLayer(densityLayer);densityLayer=null}
 if(points.length&&L.heatLayer){
  densityLayer=L.heatLayer(points,{radius:30,blur:22,maxZoom:17,max:Math.max(3,...points.map(p=>p[2]))}).addTo(densityMap);
  const bounds=L.latLngBounds(points.map(p=>[p[0],p[1]]));
  if(bounds.isValid())densityMap.fitBounds(bounds.pad(.12),{maxZoom:14});
 }else if(points.length){
  densityLayer=L.featureGroup(points.map(p=>L.circleMarker([p[0],p[1]],{radius:7,stroke:false,fillColor:'#ef233c',fillOpacity:.65}))).addTo(densityMap);
  densityMap.fitBounds(densityLayer.getBounds().pad(.12),{maxZoom:14});
 }
 status.textContent=valid.length+' sipariş konumu gösteriliyor · '+(kind==='pickup'?'Paket alış noktaları':'Teslimat adresleri')+' · '+days+' günlük veri'+(valid.length<(data||[]).length?' · '+((data||[]).length-valid.length)+' siparişte konum bilgisi yok':'');
 setTimeout(()=>densityMap.invalidateSize(),100);
}
document.getElementById('refresh-order-density')?.addEventListener('click',()=>loadOrderDensity().then(()=>notify('Yoğunluk haritası güncellendi.')).catch(e=>{document.getElementById('density-map-status').textContent='Harita yüklenemedi: '+e.message;notify(e.message)}));
document.getElementById('density-period')?.addEventListener('change',()=>loadOrderDensity().catch(e=>notify(e.message)));
document.getElementById('density-kind')?.addEventListener('change',()=>loadOrderDensity().catch(e=>notify(e.message)));

async function loadPresence(){
 const box=document.getElementById('courier-presence-list');
 box.innerHTML='<p>Kurye konumları yükleniyor…</p>';
 const leafletReady=await ensureMotoMaxLeaflet();
 if(!leafletReady){box.innerHTML='<p style="color:#df3549">Harita servisine bağlanılamadı. İnternet bağlantısını kontrol edip tekrar deneyin.</p>';return}
 if(!adminMap){adminMap=L.map('courier-map').setView([37.9,41.1],12);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(adminMap);setTimeout(()=>adminMap.invalidateSize(true),350)}
 try{
  const [presenceResult,profileResult,activeOrderResult]=await Promise.all([
   client.from('courier_presence').select('courier_id,is_online,latitude,longitude,battery_percent,updated_at,admin_blocked'),
   client.from('profiles').select('id,full_name,phone').eq('role','courier').eq('status','approved'),
   client.from('orders').select('courier_id,order_number,delivery_address,status').not('courier_id','is',null).in('status',['assigned','picked_up']).order('created_at',{ascending:false}).limit(200)
  ]);
  let presenceData=presenceResult.data||[],hasAdminBlocked=true;
  if(presenceResult.error){
   const msg=String(presenceResult.error.message||'');
   if(/admin_blocked|column .* does not exist|schema cache/i.test(msg)){
    const retry=await client.from('courier_presence').select('courier_id,is_online,latitude,longitude,battery_percent,updated_at');
    if(retry.error)throw retry.error;
    presenceData=(retry.data||[]).map(x=>({...x,admin_blocked:false}));hasAdminBlocked=false;
   }else throw presenceResult.error;
  }
  if(profileResult.error)throw profileResult.error;
  if(activeOrderResult.error)throw activeOrderResult.error;
  const activeOrderByCourier=new Map();
  (activeOrderResult.data||[]).forEach(o=>{if(!activeOrderByCourier.has(o.courier_id))activeOrderByCourier.set(o.courier_id,o)});
  let breaks=[];
  try{const br=await client.from('courier_break_requests').select('courier_id,duration_minutes,expires_at').eq('status','approved').gt('expires_at',new Date().toISOString());if(!br.error)breaks=br.data||[]}catch{}
  const breakMap=Object.fromEntries(breaks.map(x=>[x.courier_id,x]));
  const presenceById=Object.fromEntries(presenceData.map(x=>[x.courier_id,x]));
  const profiles=profileResult.data||[],names=Object.fromEntries(profiles.map(p=>[p.id,p]));
  const rows=profiles.map(p=>presenceById[p.id]||{courier_id:p.id,is_online:false,admin_blocked:false,latitude:null,longitude:null,battery_percent:null,updated_at:null});
  const now=Date.now();
  const statusOf=c=>{
   const fresh=c.updated_at&&now-new Date(c.updated_at).getTime()<120000;
   if(c.admin_blocked||!c.is_online||!fresh)return 'offline';
   if(breakMap[c.courier_id])return 'break';
   return 'online';
  };
  const online=rows.filter(c=>statusOf(c)==='online').length;
  const onBreak=rows.filter(c=>statusOf(c)==='break').length;
  document.getElementById('map-online-count').textContent=online;
  document.getElementById('map-break-count').textContent=onBreak;
  document.getElementById('map-offline-count').textContent=rows.length-online-onBreak;
  box.innerHTML=rows.length?rows.map(c=>{
   const p=names[c.courier_id]||{},state=statusOf(c),br=breakMap[c.courier_id];
   const label=state==='break'?'☕ Molada ('+Math.max(1,Math.ceil((new Date(br.expires_at)-now)/60000))+' dk kaldı)':(state==='online'?'🟢 Çevrimiçi':(c.admin_blocked?'⛔ Yönetici tarafından pasife alındı':'🟡 Çevrimdışı'));
   const updated=c.updated_at?new Date(c.updated_at).toLocaleTimeString('tr-TR'):'Henüz konum göndermedi';
   const hasCoords=c.latitude!=null&&c.longitude!=null;
   return '<article class="application courier-live-row" data-courier-status="'+state+'" data-courier-name="'+esc(p.full_name||'').toLocaleLowerCase('tr-TR')+'" data-courier-phone="'+esc(p.phone||'')+'"><div class="applicant-info"><b>'+esc(p.full_name||'Kurye')+'</b><span>'+label+' · Pil: '+(c.battery_percent==null?'Bilgi yok':'%'+c.battery_percent)+'</span><small>Son güncelleme: '+updated+(hasCoords?' · GPS konumu mevcut':' · GPS konumu yok')+'</small></div><div class="app-actions">'+(hasCoords?'<button type="button" class="approve" data-focus-courier="'+c.courier_id+'">Haritada göster</button>':'')+'<button type="button" class="'+(state==='online'?'reject':'approve')+'" data-presence-id="'+c.courier_id+'" data-presence-next="'+(state!=='online')+'">'+(state==='online'?'Çevrimdışı yap':'Çevrimiçi yap')+'</button></div></article>';
  }).join(''):'<p>Onaylı kurye bulunmuyor.</p>';
  if(!hasAdminBlocked)box.insertAdjacentHTML('afterbegin','<p class="muted">Bilgi: admin_blocked alanı bulunamadı; liste uyumluluk modunda.</p>');
  if(!window.L)return;
  Object.values(presenceMarkers).forEach(m=>adminMap.removeLayer(m));presenceMarkers={};
  const pts=[];
  for(const c of rows){
   const state=statusOf(c);
   if(state!=='offline'&&c.latitude!=null&&c.longitude!=null){
    const p=names[c.courier_id]||{},isBreak=state==='break';
    const courierIcon=L.divIcon({className:'courier-motorcycle-marker',html:'<div style="width:40px;height:40px;border-radius:50%;background:#e50918;border:3px solid #fff;box-shadow:0 3px 12px #0009;display:flex;align-items:center;justify-content:center;font-size:23px;line-height:1">🏍️</div>',iconSize:[40,40],iconAnchor:[20,20]});
    const activeOrder=activeOrderByCourier.get(c.courier_id); const popup='<b>'+esc(p.full_name||'Kurye')+'</b><br>'+(isBreak?'☕ Molada':'🟢 Çevrimiçi')+(activeOrder?'<br>📦 Sipariş: #'+esc(activeOrder.order_number||'—')+'<br>📍 Teslimat: '+esc(activeOrder.delivery_address||'Adres girilmemiş'):'<br>Aktif teslimat atanmamış')+'<br>Pil: '+(c.battery_percent==null?'bilinmiyor':'%'+c.battery_percent)+'<br>Son güncelleme: '+(c.updated_at?new Date(c.updated_at).toLocaleTimeString('tr-TR'):'—');
    const m=L.marker([c.latitude,c.longitude],{icon:courierIcon}).addTo(adminMap).bindPopup(popup);
    presenceMarkers[c.courier_id]=m;pts.push([c.latitude,c.longitude]);
   }
  }
  applyCourierMapFilters();
  document.getElementById('courier-map-sync').textContent='Son yenileme: '+new Date().toLocaleTimeString('tr-TR')+' · '+(online+onBreak)+' aktif kurye';
  if(pts.length&&!window._motomaxMapHasInitialBounds){adminMap.fitBounds(pts,{padding:[25,25],maxZoom:15});window._motomaxMapHasInitialBounds=true}
 }catch(error){
  const message=error?.message||String(error);
  box.innerHTML='<p style="color:#df3549">Kurye listesi yüklenemedi: '+esc(message)+'</p><button type="button" id="retry-courier-presence">Tekrar dene</button>';
  document.getElementById('retry-courier-presence')?.addEventListener('click',()=>loadPresence());
  notify('Kurye listesi yüklenemedi: '+message);
 }
}
function applyCourierMapFilters(){
 const search=(document.getElementById('courier-map-search')?.value||'').trim().toLocaleLowerCase('tr-TR');
 const filter=document.getElementById('courier-map-filter')?.value||'all';
 document.querySelectorAll('.courier-live-row').forEach(row=>{
  const matchesText=(row.dataset.courierName||'').includes(search)||(row.dataset.courierPhone||'').includes(search);
  const matchesStatus=filter==='all'||row.dataset.courierStatus===filter;
  row.hidden=!(matchesText&&matchesStatus);
 });
}
document.getElementById('courier-map-search')?.addEventListener('input',applyCourierMapFilters);
document.getElementById('courier-map-filter')?.addEventListener('change',applyCourierMapFilters);
document.getElementById('fit-couriers-map')?.addEventListener('click',()=>{
 const markers=Object.values(presenceMarkers);
 if(!markers.length){notify('Haritada gösterilecek aktif kurye konumu yok.');return}
 const group=L.featureGroup(markers);adminMap.fitBounds(group.getBounds().pad(.18),{maxZoom:15});
});
document.getElementById('courier-presence-list')?.addEventListener('click',e=>{
 const b=e.target.closest('[data-focus-courier]');if(!b)return;
 const marker=presenceMarkers[b.dataset.focusCourier];if(!marker){notify('Bu kuryenin güncel konumu haritada bulunmuyor.');return}
 adminMap.setView(marker.getLatLng(),17);marker.openPopup();
});
document.getElementById('retry-courier-presence')?.addEventListener('click',()=>loadPresence());

async function loadBusinesses(){
 const box=document.getElementById('business-list');
 if(!box)return;
 box.innerHTML='<p>İşletmeler yükleniyor…</p>';
 try{
  const {data:businesses,error}=await client.from('businesses').select('id,profile_id,business_name,address,created_at').order('created_at',{ascending:false});
  if(error)throw error;
  const ids=(businesses||[]).map(x=>x.profile_id).filter(Boolean);
  let profiles=[];
  if(ids.length){
   const result=await client.from('profiles').select('id,full_name,phone,status').in('id',ids);
   if(result.error)throw result.error;
   profiles=result.data||[];
  }
  const byId=Object.fromEntries(profiles.map(p=>[p.id,p]));
  box.innerHTML=businesses?.length?businesses.map(b=>{
   const p=byId[b.profile_id]||{};
   const status=p.status==='approved'?'Aktif':(p.status==='pending'?'Onay bekliyor':(p.status==='rejected'?'Reddedildi':'Hesap bilgisi yok'));
   return '<article class="application business-admin-row" data-business-name="'+esc((b.business_name||'').toLocaleLowerCase('tr-TR'))+'" data-business-phone="'+esc(p.phone||'')+'"><div class="applicant-info"><b>'+esc(b.business_name||'İşletme')+'</b><span>'+esc(b.address||'Adres girilmemiş')+'</span><small>Yetkili: '+esc(p.full_name||'—')+' · Telefon: '+esc(p.phone||'—')+' · Durum: '+status+'</small></div><small>Eklenme: '+(b.created_at?new Date(b.created_at).toLocaleDateString('tr-TR'):'—')+'</small></article>';
  }).join(''):'<p>Henüz işletme kaydı bulunmuyor.</p>';
  filterBusinesses();
 }catch(error){
  box.innerHTML='<p>İşletmeler yüklenemedi: '+esc(error.message||'Veritabanı bağlantısını kontrol edin.')+'</p>';
 }
}
function filterBusinesses(){
 const query=(document.getElementById('business-search')?.value||'').trim().toLocaleLowerCase('tr-TR');
 document.querySelectorAll('.business-admin-row').forEach(row=>{
  row.hidden=!!query&&!((row.dataset.businessName||'').includes(query)||(row.dataset.businessPhone||'').includes(query));
 });
}
document.getElementById('create-business-form')?.addEventListener('submit',async event=>{
 event.preventDefault();
 const form=event.currentTarget,button=document.getElementById('create-business-submit');
 const businessName=document.getElementById('new-business-name').value.trim();
 const fullName=document.getElementById('new-business-owner').value.trim();
 const phone=document.getElementById('new-business-phone').value.trim();
 const address=document.getElementById('new-business-address').value.trim();
 const password=document.getElementById('new-business-password').value;
 const businessLatitude=Number(document.getElementById('new-business-latitude').value);
 const businessLongitude=Number(document.getElementById('new-business-longitude').value);
 if(!document.getElementById('new-business-latitude').value||!document.getElementById('new-business-longitude').value||!Number.isFinite(businessLatitude)||!Number.isFinite(businessLongitude)){notify('İşletmeyi kaydetmeden önce haritadan konum seçin.');return}
 button.disabled=true;button.textContent='Kaydediliyor…';
 const {error}=await client.functions.invoke('admin-create-business',{body:{business_name:businessName,business_address:address,business_latitude:businessLatitude,business_longitude:businessLongitude,full_name:fullName,phone,password}});
 if(error){
  let message=error.message||'İşletme eklenemedi.';
  try{const payload=await error.context?.json();if(payload?.error)message=payload.error}catch{}
  notify(message);button.disabled=false;button.textContent='İşletmeyi kaydet';return;
 }
 form.reset();document.getElementById('new-business-latitude').value='';document.getElementById('new-business-longitude').value='';if(businessPickerMarker){businessPickerMap.removeLayer(businessPickerMarker);businessPickerMarker=null}document.getElementById('new-business-map-status').textContent='Haritadan konum seçilmedi.';notify('İşletme ve harita konumu kaydedildi; telefon ve şifreyle giriş yapabilir.');
 button.disabled=false;button.textContent='İşletmeyi kaydet';
 await loadBusinesses();
});
document.getElementById('refresh-businesses')?.addEventListener('click',()=>loadBusinesses());
document.getElementById('business-search')?.addEventListener('input',filterBusinesses);

document.getElementById('create-courier-form')?.addEventListener('submit',async event=>{
 event.preventDefault();
 const form=event.currentTarget;
 const button=document.getElementById('create-courier-submit');
 const name=document.getElementById('new-courier-name').value.trim();
 const phone=document.getElementById('new-courier-phone').value.trim();
 const password=document.getElementById('new-courier-password').value;
 button.disabled=true;button.textContent='Oluşturuluyor…';
 const {data,error}=await client.functions.invoke('admin-create-courier',{body:{full_name:name,phone,password}});
 if(error){
  let message=error.message||'Kurye hesabı oluşturulamadı.';
  try{const payload=await error.context?.json();if(payload?.error)message=payload.error}catch{}
  notify(message);button.disabled=false;button.textContent='Kurye hesabını oluştur';return;
 }
 form.reset();notify('Kurye hesabı oluşturuldu. Onay beklemeden giriş yapabilir.');
 button.disabled=false;button.textContent='Kurye hesabını oluştur';await load();
});
document.getElementById('application-list').addEventListener('click',async e=>{const b=e.target.closest('[data-review]');if(!b)return;b.disabled=true;const {error}=await client.rpc('admin_review_application',{p_profile_id:b.dataset.id,p_decision:b.dataset.review});if(error){notify(error.message);b.disabled=false;return}notify('Başvuru kararı kaydedildi.');await load()});
document.getElementById('assignment-list').addEventListener('click',async e=>{const b=e.target.closest('[data-assign]');if(!b)return;const select=document.getElementById('courier-'+b.dataset.assign);if(!select.value){notify('Önce kurye seçin.');return}b.disabled=true;const {error}=await client.rpc('admin_assign_courier',{p_order_id:b.dataset.assign,p_courier_id:select.value});if(error){notify(error.message);b.disabled=false;return}notify('Kurye siparişe atandı.');await load()});
document.getElementById('overview-workspace')?.addEventListener('click',async e=>{const b=e.target.closest('[data-assign]');if(!b)return;const select=document.getElementById('courier-'+b.dataset.assign);if(!select?.value){notify('Önce kurye seçin.');return}b.disabled=true;const {error}=await client.rpc('admin_assign_courier',{p_order_id:b.dataset.assign,p_courier_id:select.value});if(error){notify(error.message);b.disabled=false;return}notify('Kurye siparişe atandı.');await load();await loadPresence()});
document.getElementById('retry-auto-dispatch')?.addEventListener('click',async e=>{const b=e.currentTarget;b.disabled=true;const old=b.textContent;b.textContent='Dağıtılıyor…';try{const {data,error}=await client.rpc('admin_retry_auto_dispatch');if(error)throw error;notify((Number(data)||0)+' sipariş otomatik olarak kuryeye atandı.');await load()}catch(err){notify('Otomatik dağıtım yapılamadı: '+err.message)}finally{b.disabled=false;b.textContent=old}});
document.getElementById('save-dispatch-mode').addEventListener('click',async()=>{const mode=document.getElementById('dispatch-mode').value;const {error}=await client.rpc('admin_set_dispatch_mode',{p_mode:mode});if(error){notify(error.message);return}notify('Dağıtım modu kaydedildi.');await loadDispatch()});
document.getElementById('courier-presence-list').addEventListener('click',async e=>{const b=e.target.closest('[data-presence-id]');if(!b)return;b.disabled=true;const {error}=await client.rpc('admin_set_courier_presence',{p_courier_id:b.dataset.presenceId,p_online:b.dataset.presenceNext==='true'});if(error){notify(error.message);b.disabled=false;return}notify(b.dataset.presenceNext==='true'?'Kurye çevrimiçi yapıldı.':'Kurye çevrimdışı yapıldı.');await loadPresence()});
document.getElementById('refresh-presence')?.addEventListener('click',()=>loadPresence().catch(e=>notify(e.message)));
document.getElementById('refresh').addEventListener('click',()=>load().then(()=>notify('Panel güncellendi.')).catch(e=>notify(e.message)));
document.getElementById('logout').addEventListener('click',async()=>{await client.auth.signOut();location.href='index.html'});
(async()=>{try{const s=await guard();if(s){window.MotoMAXNotifications?.restoreSticky('admin');await Promise.all([load(),loadDispatch(),loadPresence(),loadBreakRequests(),loadCourierChiefs()]);client.channel('admin-live').on('postgres_changes',{event:'*',schema:'public',table:'orders'},()=>load().catch(e=>notify(e.message))).on('postgres_changes',{event:'INSERT',schema:'public',table:'orders'},payload=>{if(payload.new)window.MotoMAXNotifications?.order(payload.new,'admin')}).on('postgres_changes',{event:'INSERT',schema:'public',table:'profiles'},payload=>{const p=payload.new;if(p?.role==='courier'||p?.role==='business')window.MotoMAXNotifications?.show('Yeni başvuru', (p.role==='courier'?'Kurye':'İşletme')+' başvurusu yönetici onayı bekliyor.','motomax-profile-'+p.id)}).on('postgres_changes',{event:'*',schema:'public',table:'courier_presence'},()=>loadPresence().catch(e=>notify(e.message))).on('postgres_changes',{event:'*',schema:'public',table:'courier_break_requests'},()=>loadBreakRequests().catch(e=>notify(e.message))).subscribe();setInterval(()=>{loadPresence().catch(()=>{});loadBreakRequests().catch(()=>{})},30000)}}catch(e){notify('Veriler yüklenemedi: '+e.message)}})();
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
 const workspace=document.getElementById('overview-workspace');
 const panels=['applications','create-courier','dispatch','live-map','order-density','breaks','assignments','orders','courier-performance','shifts','integrations-admin','service-regions','customer-business','finance-module','notification-center','support-center','reporting-center','access-control','system-settings','courier-chief-management','businesses','create-business'].map(id=>document.getElementById(id)).filter(Boolean);
 function showPanel(id){
  const overview=id==='overview';
  if(welcome)welcome.hidden=!overview;
  if(metrics)metrics.hidden=true;
  const dispatchView=overview||id==='live-map'||id==='orders';
  document.body.classList.toggle('admin-dispatch-fullscreen',dispatchView);
  if(workspace)workspace.hidden=!dispatchView;
  panels.forEach(panel=>{if(panel.id==='live-map')panel.hidden=!dispatchView;else if(panel.id==='orders')panel.hidden=true;else panel.hidden=overview||panel.id!==id});
  nav?.querySelectorAll('a[href^="#"]').forEach(link=>{
   const active=link.getAttribute('href')==='#'+id;
   link.classList.toggle('active',active);
   if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
  });
  if(dispatchView){loadPresence().catch(e=>notify('Canlı harita yüklenemedi: '+e.message));if(adminMap)setTimeout(()=>adminMap.invalidateSize(true),220)}
  if(id==='order-density'){loadOrderDensity().catch(e=>{document.getElementById('density-map-status').textContent='Harita yüklenemedi: '+e.message;notify('Yoğunluk haritası yüklenemedi: '+e.message)});if(densityMap)setTimeout(()=>densityMap.invalidateSize(),150)}
  if(id==='courier-chief-management')loadCourierChiefs();
  if(id==='businesses')loadBusinesses();
  if(id==='create-business'){initNewBusinessMap();}
   if(id==='courier-performance')loadCourierPerformance().catch(e=>notify('Performans verileri yüklenemedi: '+e.message));
  if(id==='shifts')loadCourierShifts().catch(e=>notify('Vardiyalar yüklenemedi: '+e.message));
  if(id==='integrations-admin')loadAdminIntegrations().catch(e=>notify('Entegrasyon talepleri yüklenemedi: '+e.message));
  window.MotoMAXAdminModules?.load(id);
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


const adminSidebarToggle=document.getElementById('admin-sidebar-toggle');
adminSidebarToggle?.addEventListener('click',()=>{
 const mobile=window.matchMedia('(max-width: 760px)').matches;
 if(mobile){
  const opened=document.body.classList.toggle('admin-sidebar-open');
  adminSidebarToggle.setAttribute('aria-expanded',String(opened));
 }else{
  const collapsed=document.body.classList.toggle('admin-sidebar-collapsed');
  adminSidebarToggle.setAttribute('aria-expanded',String(!collapsed));
  requestAnimationFrame(()=>{if(adminMap)adminMap.invalidateSize(true);});
 }
});
document.getElementById('dashboard-all-orders')?.addEventListener('click',()=>{const link=document.querySelector('.sidebar-nav a[href="#orders"]');link?.click()});
document.getElementById('enable-admin-notifications')?.addEventListener('click',e=>window.MotoMAXNotifications?.enablePush(client,e.currentTarget));
