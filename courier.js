const toast=document.getElementById('toast');
const client=window.supabase?.createClient(window.MOTOMAX_SUPABASE_URL,window.MOTOMAX_SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
function notify(m){toast.textContent=m;toast.classList.add('show');clearTimeout(notify.timer);notify.timer=setTimeout(()=>toast.classList.remove('show'),3500)}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
let locationWatchId=null;
let trackingOrderId=null;
let lastLocationSentAt=0;
let locationWarningShown=false;
function stopLocationTracking(){if(locationWatchId!==null)navigator.geolocation.clearWatch(locationWatchId);locationWatchId=null;trackingOrderId=null;lastLocationSentAt=0}
function startLocationTracking(order){
 if(!navigator.geolocation){if(!locationWarningShown){notify('Bu cihaz konum paylaşımını desteklemiyor.');locationWarningShown=true}return}
 if(trackingOrderId===order.id&&locationWatchId!==null)return;
 stopLocationTracking();trackingOrderId=order.id;locationWarningShown=false;
 locationWatchId=navigator.geolocation.watchPosition(async position=>{
  const now=Date.now();if(now-lastLocationSentAt<10000)return;lastLocationSentAt=now;
  const {latitude,longitude,accuracy}=position.coords;
  const {error}=await client.rpc('courier_update_location',{p_order_id:order.id,p_latitude:latitude,p_longitude:longitude,p_accuracy_m:accuracy||null});
  if(error&&!locationWarningShown){notify('Konum gönderilemedi: '+error.message);locationWarningShown=true}
 },error=>{
  if(!locationWarningShown){notify(error.code===1?'Canlı takip için konum izni vermelisin.':'Konum alınamadı. GPS ayarlarını kontrol et.');locationWarningShown=true}
 },{enableHighAccuracy:true,maximumAge:5000,timeout:15000});
}
async function init(){if(!client){location.href='index.html';return}const {data:{session}}=await client.auth.getSession();if(!session){location.href='index.html';return}const {data:p,error}=await client.from('profiles').select('full_name,role,status').eq('id',session.user.id).single();if(error){notify('Hesap bilgileri geçici olarak alınamadı. Sayfayı yenileyerek tekrar deneyin.');return}if(p.role!=='courier'||p.status!=='approved'){await client.auth.signOut();location.href='index.html';return}document.getElementById('courier-name').textContent=(p.full_name||'').split(' ')[0]+'!';await loadOrders()}
async function loadOrders(){const {data,error}=await client.from('orders').select('id,order_number,customer_name,customer_phone,pickup_address,delivery_address,package_description,courier_fee,status,created_at').order('created_at',{ascending:false}).limit(100);if(error)throw error;const active=data.filter(o=>['assigned','picked_up'].includes(o.status));document.getElementById('assigned-count').textContent=data.filter(o=>o.status==='assigned').length;document.getElementById('picked-count').textContent=data.filter(o=>o.status==='picked_up').length;document.getElementById('delivered-count').textContent=data.filter(o=>o.status==='delivered').length;document.getElementById('task-list').innerHTML=active.length?active.map(o=>'<article class="task" data-id="'+o.id+'"><div class="task-top"><b>#MX-'+o.order_number+'</b><span class="status '+(o.status==='picked_up'?'onway':'preparing')+'">'+(o.status==='picked_up'?'Teslimata çıktı':'Yeni atandı')+'</span></div><div class="route"><div class="route-point pickup-point"></div><div><small>ALINACAK YER</small><b>'+esc(o.pickup_address)+'</b></div></div><div class="route"><div class="route-point drop-point"></div><div><small>TESLİMAT ADRESİ</small><b>'+esc(o.delivery_address)+'</b><p>'+esc(o.customer_name)+' · '+esc(o.customer_phone)+'</p></div></div>'+(o.status==='picked_up'?'<p class="tracking-note">📍 Canlı konum paylaşımı açık. Teslimat boyunca bu sayfayı açık tut.</p>':'')+'<div class="task-bottom"><span>Kurye ücreti: <b>'+(o.courier_fee==null?'Belirtilmedi':Number(o.courier_fee).toLocaleString('tr-TR')+' TL')+'</b></span><button class="task-action '+(o.status==='picked_up'?'secondary':'')+'" data-next="'+(o.status==='assigned'?'picked_up':'delivered')+'">'+(o.status==='assigned'?'Siparişi aldım':'Teslim edildi')+'</button></div></article>').join(''):'<div class="empty-tasks">Şu anda sana atanmış aktif sipariş yok.</div>';const picked=active.find(o=>o.status==='picked_up');if(picked)startLocationTracking(picked);else stopLocationTracking()}
document.getElementById('task-list').addEventListener('click',async e=>{const b=e.target.closest('[data-next]');if(!b)return;b.disabled=true;const card=b.closest('.task');const {error}=await client.rpc('courier_update_order_status',{p_order_id:card.dataset.id,p_new_status:b.dataset.next});if(error){notify(error.message);b.disabled=false;return}notify(b.dataset.next==='picked_up'?'Sipariş alındı. Konum izni istenebilir.':'Teslimat tamamlandı. Canlı konum paylaşımı durduruldu.');await loadOrders()});
document.getElementById('refresh').addEventListener('click',()=>loadOrders().catch(e=>notify(e.message)));
document.getElementById('logout').addEventListener('click',async()=>{stopLocationTracking();await client.auth.signOut();location.href='index.html'});
init().catch(e=>notify('Panel açılamadı: '+e.message));
