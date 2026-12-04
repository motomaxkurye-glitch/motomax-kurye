const statusEl=document.getElementById('status');
const token=new URLSearchParams(location.search).get('token')||'';
const client=window.supabase?.createClient(window.MOTOMAX_SUPABASE_URL,window.MOTOMAX_SUPABASE_ANON_KEY);
let map=null,marker=null,refreshing=false;
function showStatus(message){statusEl.textContent=message}
function initMap(){if(map||!window.L)return;map=L.map('map').setView([37.887,41.132],13);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(map)}
async function refresh(){
 if(refreshing)return;refreshing=true;
 try{
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token))throw new Error('Takip bağlantısı geçersiz.');
  const {data,error}=await client.rpc('customer_track_order',{p_token:token});
  if(error)throw error;
  const order=Array.isArray(data)?data[0]:data;
  if(!order)throw new Error('Bu takip bağlantısı bulunamadı.');
  document.getElementById('title').textContent='Sipariş #MX-'+order.order_number;
  if(order.status==='delivered'){showStatus('Sipariş teslim edildi. Canlı konum paylaşımı sona erdi.');if(map)map.remove();map=null;return}
  if(order.status==='cancelled'){showStatus('Bu sipariş iptal edildi.');if(map)map.remove();map=null;return}
  if(order.status!=='picked_up'){showStatus('Kurye siparişi teslim aldığında canlı konum burada görünecek.');return}
  if(order.latitude==null||order.longitude==null){showStatus('Kurye konumu bekleniyor. Kurye telefonunda konum izni açık olmalı.');return}
  initMap();
  const point=[Number(order.latitude),Number(order.longitude)];
  if(!marker)marker=L.marker(point).addTo(map).bindPopup('MotoMAX kuryesi');else marker.setLatLng(point);
  map.setView(point,16);
  showStatus('Kurye konumu güncellendi · '+new Date(order.updated_at).toLocaleTimeString('tr-TR'));
 }catch(error){showStatus(error.message||'Takip bilgisi alınamadı.');}
 finally{refreshing=false}
}
if(!client)showStatus('Takip sistemi şu anda açılamıyor.');
else{refresh();setInterval(refresh,10000)}
