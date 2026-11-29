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
 window.MotoMAXNotifications={show,enable,order};
})();
