const CACHE_NAME='motomax-shell-v1';
self.addEventListener('install',event=>{self.skipWaiting()});
self.addEventListener('activate',event=>{event.waitUntil(self.clients.claim())});
self.addEventListener('push',event=>{
 let data={title:'MotoMAX Kurye',body:'Yeni bir bildirimin var.',url:'./'};
 try{if(event.data)data={...data,...event.data.json()}}catch(e){if(event.data)data.body=event.data.text()}
 event.waitUntil(self.registration.showNotification(data.title||'MotoMAX Kurye',{
  body:data.body||'Yeni bir bildirimin var.',
  icon:data.icon||'./assets/motomax-logo.png',
  badge:data.badge||'./assets/motomax-logo.png',
  tag:data.tag||'motomax-push',
  data:{url:data.url||'./'},
  renotify:false,
  vibrate:[180,80,180]
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 const target=new URL(event.notification.data?.url||'./',self.location.origin).href;
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
  for(const client of list){if(client.url.startsWith(self.location.origin)){client.navigate(target);return client.focus()}}
  return self.clients.openWindow(target);
 }));
});
