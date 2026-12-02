/* MotoMAX web push registration and in-app notifications. */
(function(){
 const statusLabels={new:'Yeni sipariş',assigned:'Kurye atandı',picked_up:'Kurye teslim aldı',delivered:'Teslim edildi',cancelled:'Sipariş iptal edildi'};
 function show(title,body,tag){
  try{if('Notification'in window&&Notification.permission==='granted'&&document.visibilityState!=='visible'){
   const n=new Notification(title,{body,tag:tag||'motomax-'+Date.now(),icon:'./assets/motomax-logo.png',renotify:false});
   n.onclick=()=>{window.focus();n.close()};return;
  }}catch(e){}
  const toast=document.getElementById('toast');
  if(toast){toast.textContent='🔔 '+title+' · '+body;toast.classList.add('show');clearTimeout(show.timer);show.timer=setTimeout(()=>toast.classList.remove('show'),5000)}
 }
 async function enable(button){
  if(!('Notification'in window)){if(button)button.textContent='Tarayıcı bildirimi desteklenmiyor';return false}
  let permission=Notification.permission;
  if(permission==='default')permission=await Notification.requestPermission();
  if(button)button.textContent=permission==='granted'?'Bildirim izni açık':'Bildirim izni verilmedi';
  if(permission==='granted')show('MotoMAX bildirimleri açık','Yeni sipariş ve durum güncellemelerini alacaksın.','motomax-enabled');
  return permission==='granted';
 }
 async function enablePush(client,button){
  if(!client){show('Bildirim kurulamadı','Oturum bağlantısı bulunamadı.');return false}
  try{
   const ok=await enable(button);if(!ok)return false;
   if(!('serviceWorker'in navigator)||!('PushManager'in window))throw new Error('Bu tarayıcı arka plan bildirimlerini desteklemiyor.');
   const registration=await navigator.serviceWorker.register('./service-worker.js',{scope:'./'});
   await navigator.serviceWorker.ready;
   const response=await fetch(window.MOTOMAX_SUPABASE_URL+'/functions/v1/push-notify',{headers:{apikey:window.MOTOMAX_SUPABASE_ANON_KEY}});
   if(!response.ok)throw new Error('Push sunucusu henüz kurulmamış veya VAPID anahtarı eksik.');
   const config=await response.json();if(!config.publicKey)throw new Error('Push anahtarı bulunamadı.');
   const decode=s=>{const normalized=s.replace(/-/g,'+').replace(/_/g,'/');return Uint8Array.from(atob(normalized+'='.repeat((4-normalized.length%4)%4)),c=>c.charCodeAt(0))};
   let subscription=await registration.pushManager.getSubscription();
   if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(config.publicKey)});
   const {data:{session},error:sessionError}=await client.auth.getSession();
   if(sessionError||!session?.user)throw new Error('Oturum doğrulanamadı.');
   const raw=subscription.toJSON();
   const {error}=await client.from('push_subscriptions').upsert({user_id:session.user.id,endpoint:raw.endpoint,p256dh:raw.keys?.p256dh,auth:raw.keys?.auth,updated_at:new Date().toISOString()},{onConflict:'endpoint'});
   if(error)throw error;
   if(button)button.textContent='Arka plan bildirimleri açık';
   show('MotoMAX bildirimi hazır','Bu cihaz arka plan bildirimi için kaydedildi.','motomax-push-ready');
   return true;
  }catch(error){show('Bildirim kurulamadı',error.message||'Tekrar deneyin.');if(button)button.textContent='Bildirimleri tekrar aç';return false}
 }
 const stickyQueues={admin:[],courier:[]};
 const stickyTimers={admin:null,courier:null};
 const stickyVisible={admin:false,courier:false};
 let alertAudio=null;
 function playStickySound(){
  try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;if(!alertAudio)alertAudio=new C();if(alertAudio.state==='suspended')alertAudio.resume();const t=alertAudio.currentTime,o=alertAudio.createOscillator(),g=alertAudio.createGain();o.type='sine';o.frequency.setValueAtTime(880,t);o.frequency.setValueAtTime(1174,t+.12);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.14,t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+.42);o.connect(g);g.connect(alertAudio.destination);o.start(t);o.stop(t+.44)}catch(e){}
 }
 function ensureStickyUi(){
  if(document.getElementById('mx-sticky-order-alert'))return;
  const style=document.createElement('style');style.id='mx-sticky-order-style';style.textContent='#mx-sticky-order-alert{position:fixed;z-index:99999;top:16px;right:16px;width:min(360px,calc(100vw - 28px));padding:16px 17px;border-radius:16px;background:#17191f;color:#fff;border:1px solid #ef3348;box-shadow:0 14px 38px #0005;display:none;font:600 14px/1.45 system-ui,-apple-system,sans-serif}#mx-sticky-order-alert.mx-show{display:block;animation:mxAlertIn .2s ease-out}#mx-sticky-order-alert .mx-alert-kicker{font-size:10px;letter-spacing:1.5px;color:#ff6475;font-weight:900;margin-bottom:5px}#mx-sticky-order-alert .mx-alert-title{font-size:17px;font-weight:900;margin-bottom:5px}#mx-sticky-order-alert .mx-alert-body{font-size:13px;color:#e5e5e5;margin-bottom:13px}#mx-sticky-order-alert button{width:100%;border:0;border-radius:10px;padding:11px;background:#ef3348;color:white;font-weight:900;font-size:13px;cursor:pointer}@keyframes mxAlertIn{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:translateY(0)}}@media(max-width:520px){#mx-sticky-order-alert{top:10px;right:10px;width:calc(100vw - 20px)}}';
  document.head.appendChild(style);
  const box=document.createElement('section');box.id='mx-sticky-order-alert';box.setAttribute('role','alert');box.setAttribute('aria-live','assertive');box.innerHTML='<div class="mx-alert-kicker">MOTOMAX · YENİ PAKET</div><div class="mx-alert-title"></div><div class="mx-alert-body"></div><button type="button">GÖRDÜM</button>';document.body.appendChild(box);
  box.querySelector('button').addEventListener('click',()=>ackSticky(box.dataset.role));
 }
 function storageKey(role){return 'motomax-unseen-orders-'+role}
 function persistSticky(role){try{localStorage.setItem(storageKey(role),JSON.stringify(stickyQueues[role]))}catch(e){}}
 function renderSticky(role){
  ensureStickyUi();const box=document.getElementById('mx-sticky-order-alert'),item=stickyQueues[role][0];
  if(!item){box.classList.remove('mx-show');box.style.display='none';box.dataset.role='';stickyVisible[role]=false;return}
  box.dataset.role=role;box.querySelector('.mx-alert-title').textContent=item.title;box.querySelector('.mx-alert-body').textContent=item.body;box.style.display='block';box.classList.add('mx-show');stickyVisible[role]=true;
  clearTimeout(stickyTimers[role]);stickyTimers[role]=setTimeout(()=>{box.classList.remove('mx-show');box.style.display='none';stickyVisible[role]=false;stickyTimers[role]=setTimeout(()=>renderSticky(role),650)},3500);
 }
 function ackSticky(role){
  if(!role||!stickyQueues[role]?.length)return;
  clearTimeout(stickyTimers[role]);stickyQueues[role].shift();persistSticky(role);stickyVisible[role]=false;renderSticky(role);
 }
 function sticky(role,id,title,body){
  if(!['admin','courier'].includes(role))return;
  ensureStickyUi();const key=String(id||title+'-'+body);
  if(stickyQueues[role].some(x=>x.id===key))return;
  stickyQueues[role].push({id:key,title,body});persistSticky(role);playStickySound();if(!stickyVisible[role])renderSticky(role);
 }
 function restoreSticky(role){
  try{const rows=JSON.parse(localStorage.getItem(storageKey(role))||'[]');if(Array.isArray(rows))stickyQueues[role]=rows.filter(x=>x&&x.id&&x.title&&x.body)}catch(e){stickyQueues[role]=[]}
  if(stickyQueues[role].length){ensureStickyUi();renderSticky(role)}
 }
 function order(order,role){
  const number=order?.order_number?'#MX-'+order.order_number:'Sipariş';
  const status=statusLabels[order?.status]||'Sipariş güncellendi';
  const isAssigned=role==='courier'&&order?.status==='assigned';
  sticky(role,order?.id||number,'MotoMAX · '+(isAssigned?'Yeni görev':'Yeni paket'),isAssigned?number+' siparişi sana atandı.':number+' · '+status);
 }
 window.MotoMAXNotifications={show,enable,enablePush,order,sticky,restoreSticky,ackSticky};
 document.addEventListener('DOMContentLoaded',()=>{restoreSticky('admin');restoreSticky('courier')});
})();