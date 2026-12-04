const toast=document.getElementById('toast');
const client=window.supabase?.createClient(window.MOTOMAX_SUPABASE_URL,window.MOTOMAX_SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
function notify(m){toast.textContent=m;toast.classList.add('show');clearTimeout(notify.timer);notify.timer=setTimeout(()=>toast.classList.remove('show'),3500)}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function statusText(s){return ({new:'Kurye bekleniyor',assigned:'Kurye atandı',picked_up:'Kurye teslim aldı',delivered:'Teslim edildi',cancelled:'İptal'})[s]||s}
let businessId=null;let editingOrderId=null;
let trackingMap=null;
let trackingMarker=null;
let trackingChannel=null;
let trackingCourierId=null;
let trackingOrderId=null;
let deliveryPickerMap=null;
let deliveryPickerMarker=null;
const integrationNames={yemeksepeti:'Yemeksepeti',trendyol_yemek:'Trendyol Yemek',getir_yemek:'Getir Yemek',migros_yemek:'Migros Yemek',pos_api:'POS / Özel API'};
const integrationStatuses={requested:'Talep alındı',reviewing:'İnceleniyor',connected:'Bağlandı',rejected:'Ek bilgi gerekli'};
async function loadIntegrationRequests(){const {data,error}=await client.from('business_integration_requests').select('id,platform,status,created_at,admin_note').eq('business_id',businessId).order('created_at',{ascending:false});if(error){document.getElementById('integration-requests').innerHTML='<p class="integration-error">Entegrasyon modülünü etkinleştirmek için veritabanı kurulum SQL dosyası uygulanmalıdır.</p>';return}const latest={};(data||[]).forEach(x=>{if(!latest[x.platform])latest[x.platform]=x});Object.entries(integrationNames).forEach(([key])=>{const state=document.querySelector('[data-state="'+key+'"]');const btn=document.querySelector('[data-integration="'+key+'"]');const row=latest[key];if(row){state.textContent=integrationStatuses[row.status]||'Talep alındı';state.dataset.status=row.status;btn.disabled=row.status==='requested'||row.status==='reviewing'||row.status==='connected';btn.textContent=row.status==='connected'?'Etkin':btn.disabled?'Talep gönderildi':'Yeniden talep et'}else{state.textContent='Bağlı değil';btn.disabled=false;btn.textContent='Talep oluştur'}});const box=document.getElementById('integration-requests');box.innerHTML=Object.values(latest).length?'<b>Son entegrasyon talepleriniz</b>'+Object.values(latest).map(x=>'<div class="integration-request-row"><span>'+esc(integrationNames[x.platform]||x.platform)+'</span><strong>'+esc(integrationStatuses[x.status]||x.status)+'</strong>'+(x.admin_note?'<small>'+esc(x.admin_note)+'</small>':'')+'</div>').join(''):'<p>Henüz entegrasyon talebiniz yok.</p>'}
document.getElementById('integrations')?.addEventListener('click',async e=>{const btn=e.target.closest('[data-integration]');if(!btn||btn.disabled)return;const platform=btn.dataset.integration;if(!confirm(integrationNames[platform]+' bağlantısı için MotoMAX ekibine talep gönderilsin mi?'))return;btn.disabled=true;btn.textContent='Gönderiliyor…';const {error}=await client.from('business_integration_requests').insert({business_id:businessId,platform,status:'requested'});if(error){notify(error.code==='23505'?'Bu platform için zaten açık bir talebiniz var.':'Talep gönderilemedi: '+error.message);btn.disabled=false;btn.textContent='Talep oluştur';return}notify('Entegrasyon talebiniz MotoMAX ekibine iletildi.');await loadIntegrationRequests()});

let dashboardMap=null;
let dashboardMarkers=null;
let dashboardCourierChannel=null;
function initDashboardMap(){
 const el=document.getElementById('business-dashboard-map');
 if(!el||!window.L||dashboardMap)return;
 dashboardMap=L.map(el).setView([37.887,41.132],13);
 L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(dashboardMap);
 dashboardMarkers=L.layerGroup().addTo(dashboardMap);
 setTimeout(()=>dashboardMap.invalidateSize(),250);
}
function dashboardIcon(kind,label){
 return L.divIcon({className:'',html:'<div class="dashboard-pin '+kind+'"><span>'+label+'</span></div>',iconSize:[30,30],iconAnchor:[15,30]});
}
async function loadDashboardData(){
 const list=document.getElementById('dashboard-order-list');
 const count=document.getElementById('dashboard-order-count');
 const status=document.getElementById('dashboard-map-status');
 if(!businessId||!list)return;
 try{
  let ordersResult=await client.from('orders').select('id,order_number,customer_name,delivery_address,created_at,courier_id,status,delivery_latitude,delivery_longitude').eq('business_id',businessId).eq('status','picked_up').order('created_at',{ascending:false}).limit(50);
  let hasCoordinates=true;
  if(ordersResult.error){
   hasCoordinates=false;
   ordersResult=await client.from('orders').select('id,order_number,customer_name,delivery_address,created_at,courier_id,status').eq('business_id',businessId).eq('status','picked_up').order('created_at',{ascending:false}).limit(50);
  }
  if(ordersResult.error)throw ordersResult.error;
  const orders=ordersResult.data||[];
  count.textContent=String(orders.length);
  list.innerHTML=orders.length?orders.map(o=>'<article class="dashboard-order"><div class="dashboard-order-top"><b>#MX-'+esc(o.order_number)+' · '+esc(o.customer_name||'Müşteri')+'</b><span>Yolda</span></div><p>📍 '+esc(o.delivery_address||'Teslimat adresi belirtilmemiş')+'</p><div class="dashboard-order-bottom"><span>'+new Date(o.created_at).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'})+'</span><strong>Kurye teslim aldı</strong></div></article>').join(''):'<p class="dashboard-empty">Şu anda yolda olan siparişiniz bulunmuyor.</p>';
  if(!dashboardMap||!dashboardMarkers)return;
  dashboardMarkers.clearLayers();
  const courierIds=[...new Set(orders.map(o=>o.courier_id).filter(Boolean))];
  let locations=[];
  if(orders.length){
   const {data,error}=await client.from('courier_locations').select('courier_id,order_id,latitude,longitude,updated_at').in('order_id',orders.map(o=>o.id));
   if(error)throw error;
   locations=data||[];
  }
  const bounds=[];
  locations.forEach(loc=>{
   const point=[Number(loc.latitude),Number(loc.longitude)];
   if(!Number.isFinite(point[0])||!Number.isFinite(point[1]))return;
   L.marker(point,{icon:dashboardIcon('courier','🏍')}).bindPopup('MotoMAX kuryesi<br>Son güncelleme: '+new Date(loc.updated_at).toLocaleTimeString('tr-TR')).addTo(dashboardMarkers);
   bounds.push(point);
  });
  if(hasCoordinates){
   orders.forEach(o=>{
    const lat=Number(o.delivery_latitude),lng=Number(o.delivery_longitude);
    if(!Number.isFinite(lat)||!Number.isFinite(lng)||!o.delivery_latitude||!o.delivery_longitude)return;
    const point=[lat,lng];
    L.marker(point,{icon:dashboardIcon('customer','⌖')}).bindPopup('Müşteri: '+esc(o.customer_name||'Müşteri')+'<br>'+esc(o.delivery_address||'')).addTo(dashboardMarkers);
    bounds.push(point);
   });
  }
  if(bounds.length){dashboardMap.fitBounds(bounds,{padding:[35,35],maxZoom:15});status.textContent='Haritada '+locations.length+' kurye konumu'+(hasCoordinates?' ve kayıtlı müşteri teslimat konumları gösteriliyor.':'. Müşteri koordinatları veritabanında bulunamadı.') }
  else{dashboardMap.setView([37.887,41.132],13);status.textContent=orders.length?'Kurye konumu bekleniyor. Müşteri konumu için siparişte kayıtlı koordinat gerekli.':'Aktif teslimat olmadığı için haritada gösterilecek konum yok.'}
 }catch(error){
  list.innerHTML='<p class="dashboard-empty">Yoldaki siparişler yüklenemedi. '+esc(error.message)+'</p>';
  status.textContent='Harita verileri alınamadı: '+error.message;
 }
}
document.getElementById('dashboard-map-refresh')?.addEventListener('click',()=>loadDashboardData());

const businessSidebar=document.getElementById('business-sidebar');
const businessMenuToggle=document.getElementById('business-menu-toggle');
const businessMenuClose=document.getElementById('business-menu-close');
const businessMenuBackdrop=document.getElementById('business-menu-backdrop');
function setBusinessMenu(open){
 businessSidebar?.classList.toggle('open',open);
 businessMenuBackdrop?.classList.toggle('show',open);
 businessMenuToggle?.setAttribute('aria-expanded',String(open));
 businessMenuToggle?.setAttribute('aria-label',open?'Menüyü kapat':'Menüyü aç');
 businessMenuToggle.textContent=open?'☰':'☰';
}
businessMenuToggle?.addEventListener('click',()=>setBusinessMenu(!businessSidebar?.classList.contains('open')));
businessMenuClose?.addEventListener('click',()=>setBusinessMenu(false));
businessMenuBackdrop?.addEventListener('click',()=>setBusinessMenu(false));
document.addEventListener('keydown',e=>{if(e.key==='Escape')setBusinessMenu(false)});

document.querySelector('.business-sidebar nav')?.addEventListener('click',e=>{
 const link=e.target.closest('[data-business-page]');
 if(!link)return;
 e.preventDefault();
 setBusinessMenu(false);
 const page=link.dataset.businessPage;
 document.querySelectorAll('.business-sidebar nav a').forEach(a=>a.classList.toggle('active',a===link));
 document.querySelectorAll('.business-hero,#create-order,#my-orders,#integrations').forEach(section=>section.classList.toggle('page-visible',section.id===page));
 const dashboard=document.getElementById('dashboard');
 if(dashboard)dashboard.hidden=page!=='dashboard';
 if(page==='dashboard')setTimeout(()=>{dashboardMap?.invalidateSize();loadDashboardData()},100);
 if(page==='create-order'){
  const refreshDeliveryMap=()=>{if(deliveryPickerMap){deliveryPickerMap.invalidateSize(true);deliveryPickerMap.panTo(deliveryPickerMap.getCenter());}};
  requestAnimationFrame(()=>{refreshDeliveryMap();setTimeout(refreshDeliveryMap,250);setTimeout(refreshDeliveryMap,600);});
 }
});

async function init(){if(!client){location.href='index.html';return}const {data:{session}}=await client.auth.getSession();if(!session){location.href='index.html';return}const {data:p,error}=await client.from('profiles').select('full_name,role,status').eq('id',session.user.id).single();if(error){notify('Hesap bilgileri geçici olarak alınamadı. Sayfayı yenileyerek tekrar deneyin.');return}if(p.role!=='business'||p.status!=='approved'){await client.auth.signOut();location.href='index.html';return}document.getElementById('business-title').textContent=(p.full_name||'').split(' ')[0]+', siparişinizi oluşturun.';const {data:b,error:be}=await client.from('businesses').select('id,business_name,address').eq('profile_id',session.user.id).single();if(be)throw be;businessId=b.id;document.getElementById('pickup').value=b.address||'';document.getElementById('pickup').placeholder=b.business_name+' adresi';initDeliveryPickerMap();initDashboardMap();await loadOrders();await loadDashboardData();client.channel('business-orders-'+businessId).on('postgres_changes',{event:'INSERT',schema:'public',table:'orders',filter:'business_id=eq.'+businessId},payload=>{if(payload.new)window.MotoMAXNotifications?.order(payload.new,'business');loadOrders().catch(e=>notify(e.message));loadDashboardData()}).on('postgres_changes',{event:'UPDATE',schema:'public',table:'orders',filter:'business_id=eq.'+businessId},payload=>{if(payload.new&&payload.old?.status!==payload.new.status)window.MotoMAXNotifications?.order(payload.new,'business');loadOrders().catch(e=>notify(e.message));loadDashboardData()}).subscribe();dashboardCourierChannel=client.channel('business-dashboard-locations').on('postgres_changes',{event:'*',schema:'public',table:'courier_locations'},()=>loadDashboardData()).subscribe();}
function initDeliveryPickerMap(){const el=document.getElementById('delivery-picker-map');if(!el||!window.L)return;deliveryPickerMap=L.map(el).setView([37.887,41.132],13);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(deliveryPickerMap);deliveryPickerMap.on('click',e=>{const {lat,lng}=e.latlng;document.getElementById('delivery-latitude').value=lat.toFixed(7);document.getElementById('delivery-longitude').value=lng.toFixed(7);if(!deliveryPickerMarker)deliveryPickerMarker=L.marker([lat,lng]).addTo(deliveryPickerMap);else deliveryPickerMarker.setLatLng([lat,lng]);document.getElementById('delivery-pin-status').textContent='Konum seçildi: '+lat.toFixed(5)+', '+lng.toFixed(5);});setTimeout(()=>deliveryPickerMap.invalidateSize(),200)}
async function loadOrders(){
 const fields='id,order_number,customer_name,customer_phone,delivery_address,package_description,order_price,payment_method,status,created_at,courier_id';
 let {data,error}=await client.from('orders').select(fields+',customer_tracking_token').eq('business_id',businessId).order('created_at',{ascending:false}).limit(50);
 if(error){
  const fallback=await client.from('orders').select(fields).eq('business_id',businessId).order('created_at',{ascending:false}).limit(50);
  if(fallback.error)throw fallback.error;
  data=fallback.data;
 }
 document.getElementById('order-history').innerHTML=data.length?data.map(o=>{
  const trackingLink=o.customer_tracking_token?new URL('/customer-track.html?token='+encodeURIComponent(o.customer_tracking_token),location.origin).href:'';
  const canShare=trackingLink&&!['cancelled','delivered'].includes(o.status);
  return '<div class="history-row"><div><b>#MX-'+o.order_number+' · '+esc(o.customer_name)+'</b><small>'+esc(o.delivery_address)+' · '+new Date(o.created_at).toLocaleString('tr-TR')+'</small></div><div class="history-actions"><span class="status">'+statusText(o.status)+'</span>'+(canShare?'<button class="track-button" data-share-tracking="'+o.id+'" data-track-token="'+esc(o.customer_tracking_token)+'" data-track-phone="'+esc(o.customer_phone||'')+'">✉ SMS ile takip linki</button>':'')+(o.status==='picked_up'&&o.courier_id?'<button class="track-button" data-track-order="'+o.id+'" data-track-courier="'+o.courier_id+'">📍 Canlı takip</button>':'')+(o.status==='new'&&!o.courier_id?'<button class="order-edit-button" data-edit-order="'+o.id+'" data-customer="'+esc(o.customer_name||'')+'" data-phone="'+esc(o.customer_phone||'')+'" data-address="'+esc(o.delivery_address||'')+'" data-description="'+esc(o.package_description||'')+'" data-price="'+(o.order_price??'')+'" data-payment="'+esc(o.payment_method||'online')+'">Düzenle</button><button class="order-cancel-button" data-cancel-order="'+o.id+'">İptal et</button>':'')+'</div></div>'
 }).join(''):'<p>Henüz siparişiniz bulunmuyor.</p>'
}
function updateMap(lat,lng,updatedAt){const point=[lat,lng];if(!trackingMap){trackingMap=L.map('courier-map').setView(point,16);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(trackingMap)}if(!trackingMarker)trackingMarker=L.marker(point).addTo(trackingMap).bindPopup('MotoMAX kuryesi');else trackingMarker.setLatLng(point);trackingMarker.openPopup();trackingMap.setView(point,16);document.getElementById('tracking-status').textContent='Son konum: '+new Date(updatedAt).toLocaleTimeString('tr-TR')}
async function refreshTrackingLocation(){if(!trackingCourierId||!trackingOrderId)return;const {data,error}=await client.from('courier_locations').select('latitude,longitude,updated_at,order_id').eq('courier_id',trackingCourierId).eq('order_id',trackingOrderId).maybeSingle();if(error){document.getElementById('tracking-status').textContent='Konum okunamadı: '+error.message;return}if(data)updateMap(data.latitude,data.longitude,data.updated_at);else document.getElementById('tracking-status').textContent='Kurye konumu bekleniyor. Kurye telefonunda konum izni açık olmalı.'}
async function showTracking(orderId,courierId){trackingOrderId=orderId;trackingCourierId=courierId;document.getElementById('tracking-card').hidden=false;document.getElementById('tracking-title').textContent='Sipariş #MX-'+(document.querySelector('[data-track-order="'+orderId+'"]')?.closest('.history-row')?.querySelector('b')?.textContent.split(' · ')[0].replace('#MX-','')||'');document.getElementById('tracking-status').textContent='Kurye konumu bekleniyor…';if(trackingChannel)await client.removeChannel(trackingChannel);await refreshTrackingLocation();trackingChannel=client.channel('courier-location-'+courierId).on('postgres_changes',{event:'*',schema:'public',table:'courier_locations',filter:'courier_id=eq.'+courierId},payload=>{const row=payload.new;if(row&&row.order_id===trackingOrderId)updateMap(row.latitude,row.longitude,row.updated_at)}).subscribe();setTimeout(()=>trackingMap?.invalidateSize(),150)}
document.getElementById('order-history').addEventListener('click',e=>{
 const share=e.target.closest('[data-share-tracking]');
 if(share){
  const phone=String(share.dataset.trackPhone||'').replace(/\\D/g,'');
  if(!/^05\\d{9}$/.test(phone)){notify('Müşteri telefon numarası geçerli değil.');return}
  const token=share.dataset.trackToken;
  const link=new URL('/customer-track.html?token='+encodeURIComponent(token),location.origin).href;
  const text='MotoMAX siparişiniz için canlı kurye takip bağlantısı: '+link+' (Kurye teslimatı aldığında konum görünür.)';
  location.href='sms:+90'+phone.slice(1)+'?body='+encodeURIComponent(text);
  return;
 }
 const b=e.target.closest('[data-track-order]');
 if(b)showTracking(b.dataset.trackOrder,b.dataset.trackCourier).catch(err=>notify(err.message))
});
document.getElementById('order-history').addEventListener('click',async e=>{const edit=e.target.closest('[data-edit-order]');if(edit){editingOrderId=edit.dataset.editOrder;document.getElementById('edit-customer').value=edit.dataset.customer||'';document.getElementById('edit-phone').value=edit.dataset.phone||'';document.getElementById('edit-address').value=edit.dataset.address||'';document.getElementById('edit-description').value=edit.dataset.description||'';document.getElementById('edit-price').value=edit.dataset.price||'';document.getElementById('edit-payment').value=edit.dataset.payment||'online';document.getElementById('edit-order-dialog').showModal();return}const cancel=e.target.closest('[data-cancel-order]');if(cancel){if(!confirm('Bu siparişi iptal etmek istediğinize emin misiniz?'))return;cancel.disabled=true;const {error}=await client.rpc('business_cancel_order',{p_order_id:cancel.dataset.cancelOrder});cancel.disabled=false;if(error){notify('Sipariş iptal edilemedi: '+error.message);return}notify('Sipariş iptal edildi.');await loadOrders().catch(err=>notify(err.message));}});
document.getElementById('close-edit-order').addEventListener('click',()=>document.getElementById('edit-order-dialog').close());
document.getElementById('edit-order-form').addEventListener('submit',async e=>{e.preventDefault();if(!editingOrderId)return;const phone=document.getElementById('edit-phone').value.replace(/\D/g,'');if(!/^05\d{9}$/.test(phone)){notify('Telefon numarasını 05xxxxxxxxx biçiminde girin.');return}const price=Number(document.getElementById('edit-price').value);if(!Number.isFinite(price)||price<0){notify('Sipariş fiyatını kontrol edin.');return}const save=document.getElementById('save-edit-order');save.disabled=true;const {error}=await client.rpc('business_update_order',{p_order_id:editingOrderId,p_customer_name:document.getElementById('edit-customer').value.trim(),p_customer_phone:phone,p_delivery_address:document.getElementById('edit-address').value.trim(),p_package_description:document.getElementById('edit-description').value.trim()||null,p_order_price:price,p_payment_method:document.getElementById('edit-payment').value});save.disabled=false;if(error){notify('Sipariş güncellenemedi: '+error.message);return}document.getElementById('edit-order-dialog').close();editingOrderId=null;notify('Sipariş bilgileri güncellendi.');await loadOrders().catch(err=>notify(err.message));});
document.getElementById('close-tracking').addEventListener('click',async()=>{document.getElementById('tracking-card').hidden=true;if(trackingChannel){await client.removeChannel(trackingChannel);trackingChannel=null}trackingCourierId=null;trackingOrderId=null});

let customerLookupTimer=null;
let lastCustomerLookup='';
function normalizeCustomerPhone(value){
 let phone=String(value||'').replace(/\D/g,'');
 if(phone.startsWith('0090'))phone=phone.slice(4);
 else if(phone.startsWith('90')&&phone.length===12)phone=phone.slice(2);
 if(phone.length===10&&phone.startsWith('5'))phone='0'+phone;
 return /^05\d{9}$/.test(phone)?phone:null;
}
function setCustomerLocationHint(message,isError=false){
 const el=document.getElementById('customer-location-hint');
 if(el){el.textContent=message;el.classList.toggle('error',isError)}
}
async function lookupCustomerLocation(){
 const phone=normalizeCustomerPhone(document.getElementById('phone').value);
 if(!phone||!businessId||phone===lastCustomerLookup)return;
 lastCustomerLookup=phone;
 setCustomerLocationHint('Kayıtlı müşteri adresi aranıyor…');
 const {data,error}=await client.from('business_customer_locations')
  .select('delivery_address,delivery_latitude,delivery_longitude')
  .eq('business_id',businessId).eq('customer_phone',phone).maybeSingle();
 if(error){
  lastCustomerLookup='';
  setCustomerLocationHint('Kayıtlı adres özelliğini etkinleştirmek için Supabase SQL kurulumu gerekiyor.',true);
  return;
 }
 if(!data){
  setCustomerLocationHint('Bu numara için kayıtlı adres yok. İlk siparişte adresi ve konumu seçin.');
  return;
 }
 document.getElementById('dropoff').value=data.delivery_address||'';
 const lat=data.delivery_latitude,lng=data.delivery_longitude;
 if(lat!==null&&lng!==null&&Number.isFinite(Number(lat))&&Number.isFinite(Number(lng))){
  document.getElementById('delivery-latitude').value=String(lat);
  document.getElementById('delivery-longitude').value=String(lng);
  if(deliveryPickerMap){
   const point=[Number(lat),Number(lng)];
   if(!deliveryPickerMarker)deliveryPickerMarker=L.marker(point).addTo(deliveryPickerMap);
   else deliveryPickerMarker.setLatLng(point);
   deliveryPickerMap.setView(point,16);
  }
  document.getElementById('delivery-pin-status').textContent='Kayıtlı müşteri konumu otomatik yüklendi.';
  setCustomerLocationHint('Kayıtlı müşteri adresi ve harita konumu otomatik getirildi.');
 }else{
  setCustomerLocationHint('Kayıtlı adres getirildi. Harita konumu henüz kayıtlı değil.');
 }
}
const customerPhoneInput=document.getElementById('phone');
customerPhoneInput?.addEventListener('input',()=>{
 const phone=normalizeCustomerPhone(customerPhoneInput.value);
 if(!phone){lastCustomerLookup='';clearTimeout(customerLookupTimer);setCustomerLocationHint('Telefon numarasını tamamlayın; kayıtlı adres otomatik aranacak.');return}
 clearTimeout(customerLookupTimer);
 customerLookupTimer=setTimeout(()=>lookupCustomerLocation().catch(err=>{lastCustomerLookup='';setCustomerLocationHint('Adres aranamadı: '+err.message,true)}),450);
});
customerPhoneInput?.addEventListener('blur',()=>lookupCustomerLocation().catch(err=>{lastCustomerLookup='';setCustomerLocationHint('Adres aranamadı: '+err.message,true)}));

let orderSubmissionInProgress=false;
document.getElementById('order-form').addEventListener('submit',async e=>{e.preventDefault();if(!businessId||orderSubmissionInProgress)return;orderSubmissionInProgress=true;const form=e.currentTarget;const submitButtons=[...form.querySelectorAll('button[type="submit"],input[type="submit"]')];const originalButtonTexts=submitButtons.map(b=>b.textContent);submitButtons.forEach(b=>{b.disabled=true});let phone=document.getElementById('phone').value.replace(/\D/g,'');if(phone.startsWith('0090'))phone=phone.slice(4);else if(phone.startsWith('90')&&phone.length===12)phone=phone.slice(2);if(phone.length===10&&phone.startsWith('5'))phone='0'+phone;if(!/^05\d{9}$/.test(phone)){notify('Telefon numarasını 05xxxxxxxxx biçiminde girin. Örnek: 05551234567');return}const pickupAddress=document.getElementById('pickup').value.trim();const orderPrice=Number(document.getElementById('order-price').value);if(!Number.isFinite(orderPrice)||orderPrice<0){notify('Sipariş fiyatını doğru girin.');return;}let pickupLatitude=null,pickupLongitude=null,deliveryLatitude=null,deliveryLongitude=null;const {data:dispatch,error:dispatchError}=await client.from('dispatch_settings').select('mode').eq('id',1).single();if(dispatchError){notify(dispatchError.message);return}async function geocode(address){const r=await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=tr&q='+encodeURIComponent(address));const a=await r.json();return a.length?{lat:Number(a[0].lat),lng:Number(a[0].lon)}:null}try{const selectedLat=document.getElementById('delivery-latitude').value,selectedLng=document.getElementById('delivery-longitude').value;if(selectedLat&&selectedLng){deliveryLatitude=Number(selectedLat);deliveryLongitude=Number(selectedLng)}else{const dp=await geocode(document.getElementById('dropoff').value.trim());if(dp){deliveryLatitude=dp.lat;deliveryLongitude=dp.lng}}const pp=await geocode(pickupAddress);if(pp){pickupLatitude=pp.lat;pickupLongitude=pp.lng}if(dispatch.mode==='auto'&&!pp){notify('Otomatik atama için alış adresi haritada bulunamadı. Adresi mahalle, cadde ve ilçe ile ayrıntılı yazın.');return}}catch(err){if(dispatch.mode==='auto'){notify('Alış adresi haritada bulunamadı. Otomatik atama yapılamadı.');return}}const order={business_id:businessId,pickup_latitude:pickupLatitude,pickup_longitude:pickupLongitude,delivery_latitude:deliveryLatitude,delivery_longitude:deliveryLongitude,customer_name:document.getElementById('customer').value.trim(),customer_phone:phone,pickup_address:pickupAddress,delivery_address:document.getElementById('dropoff').value.trim(),package_description:document.getElementById('description').value.trim()||null,payment_type:document.getElementById('payment').value==='cash'?'cash_on_delivery':'customer_pays',payment_method:document.getElementById('payment').value,order_price:orderPrice};try{const {error}=await client.from('orders').insert(order);if(error){notify('Sipariş kaydedilemedi: '+error.message);return}
const {error:locationSaveError}=await client.from('business_customer_locations').upsert({
 business_id:businessId,customer_phone:phone,delivery_address:order.delivery_address,
 delivery_latitude:deliveryLatitude,delivery_longitude:deliveryLongitude,updated_at:new Date().toISOString()
},{onConflict:'business_id,customer_phone'});
if(locationSaveError)notify('Sipariş kaydedildi; müşteri konumu hafızaya alınamadı. Supabase SQL kurulumunu kontrol edin.');
form.reset();lastCustomerLookup='';setCustomerLocationHint('Telefon numarası girildiğinde kayıtlı müşteri adresi otomatik aranır.');document.getElementById('pickup').value=pickupAddress;if(deliveryPickerMarker){deliveryPickerMap.removeLayer(deliveryPickerMarker);deliveryPickerMarker=null}document.getElementById('delivery-pin-status').textContent='Henüz haritadan konum seçilmedi.';notify('Siparişiniz kaydedildi. Yeni paketi hemen oluşturabilirsiniz.');try{await loadOrders()}catch(refreshError){notify('Sipariş kaydedildi ancak liste yenilenemedi. Yenile düğmesini kullanın.')}}catch(error){notify('İşlem sırasında hata: '+error.message)}finally{orderSubmissionInProgress=false;submitButtons.forEach((b,i)=>{b.disabled=false;if(b.tagName==='BUTTON')b.textContent=originalButtonTexts[i]})}});
document.getElementById('refresh').addEventListener('click',()=>loadOrders().catch(e=>notify(e.message)));
document.getElementById('logout').addEventListener('click',async()=>{if(trackingChannel)await client.removeChannel(trackingChannel);await client.auth.signOut();location.href='index.html'});
init().catch(e=>notify('Panel açılamadı: '+e.message));

document.getElementById('enable-business-notifications')?.addEventListener('click',e=>window.MotoMAXNotifications?.enablePush(client,e.currentTarget));
