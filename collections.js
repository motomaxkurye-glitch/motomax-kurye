const toast=document.getElementById('toast');
const client=window.supabase?.createClient(window.MOTOMAX_SUPABASE_URL,window.MOTOMAX_SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
function notify(m){toast.textContent=m;toast.classList.add('show');clearTimeout(notify.timer);notify.timer=setTimeout(()=>toast.classList.remove('show'),3500)}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function money(v){return new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY'}).format(Number(v)||0)}
async function guard(){if(!client){location.href='index.html';return false}const {data:{session}}=await client.auth.getSession();if(!session){location.href='index.html';return false}const {data:p,error}=await client.from('profiles').select('role,status').eq('id',session.user.id).single();if(error||!p||p.role!=='admin'||p.status!=='approved'){await client.auth.signOut();location.href='index.html';return false}return true}
async function loadCollections(){
 const [{data:orders,error:e1},{data:businesses,error:e2},{data:couriers,error:e3}]=await Promise.all([
  client.from('orders').select('id,order_number,business_id,courier_id,customer_name,order_price,payment_method,status,created_at,delivered_at').eq('status','delivered').order('created_at',{ascending:false}).limit(1000),
  client.from('businesses').select('id,business_name'),
  client.from('profiles').select('id,full_name').eq('role','courier')
 ]);
 if(e1)throw e1;if(e2)throw e2;if(e3)throw e3;
 const businessNames=Object.fromEntries((businesses||[]).map(x=>[x.id,x.business_name]));
 const courierNames=Object.fromEntries((couriers||[]).map(x=>[x.id,x.full_name]));
 const rows=orders||[];let cash=0,card=0;const groups=new Map();
 for(const o of rows){const amount=Number(o.order_price)||0;const method=o.payment_method; if(method==='cash')cash+=amount; if(method==='card')card+=amount;
  const key=(o.courier_id||'unassigned')+'|'+(o.business_id||'unknown');
  if(!groups.has(key))groups.set(key,{courier:courierNames[o.courier_id]||'Kurye bilgisi yok',business:businessNames[o.business_id]||'İşletme bilgisi yok',cash:0,card:0,count:0,other:0});
  const g=groups.get(key);g.count++;if(method==='cash')g.cash+=amount;else if(method==='card')g.card+=amount;else g.other+=amount;
 }
 document.getElementById('total-cash').textContent=money(cash);document.getElementById('total-card').textContent=money(card);document.getElementById('total-all').textContent=money(cash+card);
 const grouped=[...groups.values()].sort((a,b)=>(b.cash+b.card)-(a.cash+a.card));
 document.getElementById('collection-groups').innerHTML=grouped.length?grouped.map(g=>'<article class="collection-group"><div class="collection-group-head"><b>'+esc(g.courier)+'</b><span>'+esc(g.business)+'</span></div><div class="collection-numbers"><div><small>Nakit</small><b>'+money(g.cash)+'</b></div><div><small>Kredi kartı</small><b>'+money(g.card)+'</b></div><div><small>Toplam</small><b>'+money(g.cash+g.card)+'</b></div><div><small>Sipariş</small><b>'+g.count+'</b></div></div>'+(g.other?'<small class="collection-note">Ödeme türü belirtilmemiş: '+money(g.other)+'</small>':'')+'</article>').join(''):'<p>Henüz teslim edilmiş sipariş bulunmuyor.</p>';
 document.getElementById('collection-details').innerHTML=rows.length?'<div class="collection-table-wrap"><table class="collection-table"><thead><tr><th>Sipariş</th><th>Kurye</th><th>İşletme</th><th>Ödeme</th><th>Tutar</th><th>Teslim tarihi</th></tr></thead><tbody>'+rows.map(o=>'<tr><td>#MX-'+esc(o.order_number)+'</td><td>'+esc(courierNames[o.courier_id]||'Atanmamış')+'</td><td>'+esc(businessNames[o.business_id]||'Bilinmiyor')+'</td><td>'+({cash:'Nakit',card:'Kredi kartı',online:'Online'}[o.payment_method]||'Belirtilmemiş')+'</td><td>'+money(o.order_price)+'</td><td>'+new Date(o.delivered_at||o.created_at).toLocaleString('tr-TR')+'</td></tr>').join('')+'</tbody></table></div>':'<p>Henüz teslim edilmiş sipariş bulunmuyor.</p>';
}
document.getElementById('refresh-collections').addEventListener('click',()=>loadCollections().then(()=>notify('Tahsilatlar güncellendi.')).catch(e=>notify(e.message)));
document.getElementById('logout').addEventListener('click',async()=>{await client.auth.signOut();location.href='index.html'});
(async()=>{try{if(await guard())await loadCollections()}catch(e){notify('Tahsilatlar yüklenemedi: '+e.message)}})();