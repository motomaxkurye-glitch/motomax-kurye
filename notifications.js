/* MotoMAX in-app and browser notifications. Browser notifications work while this app tab is open. */
(function(){
 const statusLabels={new:'Yeni sipariş',assigned:'Kurye atandı',picked_up:'Kurye teslim aldı',delivered:'Teslim edildi',cancelled:'Sipariş iptal edildi'};
 function show(title,body,tag){
  try{
   if('Notification'in window&&Notification.permission==='granted'&&document.visibilityState!=='visible'){
    const n=new Notification(title,{body,tag:tag||'motomax-'+Date.now(),icon:'./assets/motomax-logo.png',renotify:false});
    n.onclick=()=>{window.focus();n.close()};
    return;
   }
  }catch(e){}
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
   if(!('serviceWorker'in navigator)||!('PushManager'in window)){show('Push desteklenmiyor','Bu tarayıcı arka plan bildirimlerini desteklemiyor.');return false}
   const registration=await navigator.serviceWorker.register('./service-worker.js',{scope:'./'});
   await navigator.serviceWorker.ready;
   const response=await fetch(window.MOTOMAX_SUPABASE_URL+'/functions/v1/push-notify',{headers:{apikey:window.MOTOMAX_SUPABASE_ANON_KEY}});
   if(!response.ok)throw new Error('Bildirim sunucusu henüz kurulmamış. Supabase Edge Function dağıtılmalı.');
   const config=await response.json();if(!config.publicKey)throw new Error('Push anahtarı bulunamadı.');
   const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
   let subscription=await registration.pushManager.getSubscription();
   if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(config.publicKey)});
   const {data:{session},error:sessionError}=await client.auth.getSession();
   if(sessionError||!session?.user)throw new Error('Oturum doğrulanamadı.');
   const raw=subscription.toJSON();
   const {error}=await client.from('push_subscriptions').upsert({user_id:session.user.id,endpoint:raw.endpoint,p256dh:raw.keys?.p256dh,auth:raw.keys?.auth,updated_at:new Date().toISOString()},{onConflict:'endpoint'});
   if(error)throw error;
   if(button)button.textContent='Arka plan bildirimleri açık';
   show('MotoMAX bildirimleri etkin','Uygulama kapalıyken de bildirim alabilirsin.','motomax-push-ready');
   return true;
  }catch(error){show('Bildirim kurulamadı',error.message||'Tekrar deneyin.');if(button)button.textContent='Bildirimleri tekrar aç';return false}
 }
  if(!('Notification'in window)){if(button)button.textContent='Tarayıcı bildirimi desteklenmiyor';return false}
  let permission=Notification.permission;
  if(permission==='default')permission=await Notification.requestPermission();
  if(button)button.textContent=permission==='granted'?'Bildirimler açık':'Bildirim izni verilmedi';
  if(permission==='granted')show('MotoMAX bildirimleri açık','Yeni sipariş ve durum güncellemelerini alacaksın.','motomax-enabled');
  return permission==='granted';
 }
 function order(order,role){
  const number=order?.order_number?'#MX-'+order.order_number:'Sipariş';
  const status=statusLabels[order?.status]||'Sipariş güncellendi';
  const body=role==='courier'&&order?.status==='assigned'?number+' siparişi sana atandı.':number+' · '+status;
  show('MotoMAX · '+(role==='courier'&&order?.status==='assigned'?'Yeni görev':status),body,'motomax-'+(order?.id||'order')+'-'+(order?.status||'update'));
 }
 window.MotoMAXNotifications={show,enable,enablePush,order};
})();
