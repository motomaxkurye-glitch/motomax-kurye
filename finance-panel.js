(()=>{
const toast=document.getElementById('toast');
const client=window.supabase?.createClient(window.MOTOMAX_SUPABASE_URL,window.MOTOMAX_SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
function notify(m){toast.textContent=m;toast.classList.add('show');clearTimeout(notify.timer);notify.timer=setTimeout(()=>toast.classList.remove('show'),3500)}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function statusText(s){return ({new:'Yeni',assigned:'Kurye atandı',picked_up:'Kurye aldı',delivered:'Teslim edildi',cancelled:'İptal'})[s]||s}
function money(v){return new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY'}).format(Number(v)||0)}
async function loadAccounting(){const {data:orders,error}=await client.from('orders').select('id,order_number,customer_name,order_price,payment_method,business_fee,courier_payout,delivery_distance_km,status,created_at').order('created_at',{ascending:false}).limit(500);if(error)throw error;const delivered=(orders||[]).filter(o=>o.status==='delivered');const income=delivered.reduce((s,o)=>s+Number(o.business_fee||0),0),payout=delivered.reduce((s,o)=>s+Number(o.courier_payout||0),0);document.getElementById('finance-income').textContent=money(income);document.getElementById('finance-payout').textContent=money(payout);document.getElementById('finance-profit').textContent=money(income-payout);const list=document.getElementById('accounting-list');list.innerHTML=orders?.length?orders.map(o=>'<div class="finance-row"><div class="finance-order"><b>#MX-'+o.order_number+' · '+esc(o.customer_name)+'</b><small>Sipariş: '+money(o.order_price)+' · '+({online:'Online',card:'Kredi kartı',cash:'Nakit'}[o.payment_method]||'Ödeme bilgisi yok')+' · '+statusText(o.status)+' · Mesafe: '+(o.delivery_distance_km==null?'Konum yok':Number(o.delivery_distance_km).toFixed(2)+' km')+'</small></div><div><small>İşletme ücreti</small><b>'+money(o.business_fee)+'</b></div><div><small>Kurye hakedişi</small><b>'+money(o.courier_payout)+'</b></div></div>').join(''):'<p>Henüz sipariş bulunmuyor.</p>';const {data:p,error:pe}=await client.from('motomax_pricing').select('business_base_fee,courier_base_fee,included_km,business_extra_km_fee,courier_extra_km_fee').eq('id',1).single();if(pe)throw pe;for(const [id,val] of Object.entries({'pricing-business':p.business_base_fee,'pricing-courier':p.courier_base_fee,'pricing-included-km':p.included_km,'pricing-business-extra':p.business_extra_km_fee,'pricing-courier-extra':p.courier_extra_km_fee}))document.getElementById(id).value=val;}
async function loadCollections(){
 const [{data:orders,error:e1},{data:businesses,error:e2},{data:couriers,error:e3}]=await Promise.all([
  client.from('orders').select('id,order_number,business_id,courier_id,customer_name,order_price,payment_method,business_fee,courier_payout,status,created_at,delivered_at').eq('status','delivered').order('created_at',{ascending:false}).limit(1000),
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

async function loadCourierOptions(){
 const select=document.getElementById('payout-courier-select');
 const {data,error}=await client.from('profiles').select('id,full_name').eq('role','courier').order('full_name');
 if(error)throw error;
 const current=select.value;
 select.innerHTML='<option value="">Kurye seçin</option>'+(data||[]).map(c=>'<option value="'+esc(c.id)+'">'+esc(c.full_name||'İsimsiz kurye')+'</option>').join('');
 if((data||[]).some(c=>c.id===current))select.value=current;
}
async function loadCourierPayout(){
 const courierId=document.getElementById('payout-courier-select').value;
 const dateValue=document.getElementById('payout-date').value;
 const list=document.getElementById('courier-payout-list');
 if(!courierId){list.innerHTML='<p>Hakedişini görüntülemek için kurye seçin.</p>';document.getElementById('payout-order-count').textContent='0';document.getElementById('payout-total').textContent=money(0);return}
 if(!dateValue){list.innerHTML='<p>Haftalık hakedişi görmek için takvimden bir gün seçin.</p>';return}
 const [year,month,day]=dateValue.split('-').map(Number);
 const selected=new Date(year,month-1,day);
 const from=new Date(year,month-1,day-(selected.getDay()+6)%7);
 const to=new Date(from);to.setDate(from.getDate()+7);
 const dateFmt=d=>d.toLocaleDateString('tr-TR');
 const rangeLabel=dateFmt(from)+' – '+dateFmt(new Date(to.getTime()-1));
 list.textContent='Haftalık hakedişler yükleniyor…';
 const {data:orders,error}=await client.from('orders').select('id,order_number,customer_name,business_fee,courier_payout,courier_fee,delivery_distance_km,delivered_at,updated_at').eq('courier_id',courierId).eq('status','delivered').gte('delivered_at',from.toISOString()).lt('delivered_at',to.toISOString()).order('delivered_at',{ascending:false}).limit(2000);
 if(error)throw error;
 const rows=orders||[];
 const total=rows.reduce((sum,o)=>sum+Number(o.courier_payout??o.courier_fee??0),0);
 document.getElementById('payout-order-count').textContent=String(rows.length);
 document.getElementById('payout-total').textContent=money(total);
 list.innerHTML='<p class="finance-help">Seçilen hafta: '+rangeLabel+'</p>'+(rows.length?'<div class="collection-table-wrap"><table class="collection-table"><thead><tr><th>Sipariş</th><th>Müşteri</th><th>Mesafe</th><th>Hakediş</th><th>Teslim tarihi</th></tr></thead><tbody>'+rows.map(o=>'<tr><td>#MX-'+esc(o.order_number)+'</td><td>'+esc(o.customer_name||'—')+'</td><td>'+(o.delivery_distance_km==null?'—':Number(o.delivery_distance_km).toFixed(2)+' km')+'</td><td>'+money(o.courier_payout??o.courier_fee)+'</td><td>'+new Date(o.delivered_at||o.updated_at).toLocaleString('tr-TR')+'</td></tr>').join('')+'</tbody></table></div>':'<p>Seçilen hafta bu kuryeye ait teslim edilmiş sipariş bulunmuyor.</p>');
}


async function loadBusinessAccountOptions(){
 const select=document.getElementById('business-account-select');
 const current=select.value;
 const {data,error}=await client.from('businesses').select('id,business_name').order('business_name');
 if(error)throw error;
 select.innerHTML='<option value="">İşletme seçin</option>'+(data||[]).map(b=>'<option value="'+esc(b.id)+'">'+esc(b.business_name||'İsimsiz işletme')+'</option>').join('');
 if((data||[]).some(b=>b.id===current))select.value=current;
}
async function loadBusinessAccount(){
 const businessId=document.getElementById('business-account-select').value;
 const history=document.getElementById('business-account-history');
 if(!businessId){history.innerHTML='<p>Cari hesabını görüntülemek için işletme seçin.</p>';['business-account-charges','business-account-payments','business-account-balance'].forEach(id=>document.getElementById(id).textContent=money(0));return}
 const fromValue=document.getElementById('business-account-from').value;
 const toValue=document.getElementById('business-account-to').value;
 history.textContent='Cari hareketler yükleniyor…';
 const {data,error}=await client.from('business_account_transactions').select('id,order_id,entry_type,description,amount,occurred_at').eq('business_id',businessId).order('occurred_at',{ascending:false}).limit(10000);
 if(error)throw error;
 const allRows=data||[];
 const charges=allRows.filter(x=>x.entry_type==='charge').reduce((sum,x)=>sum+Number(x.amount||0),0);
 const payments=allRows.filter(x=>x.entry_type==='payment').reduce((sum,x)=>sum+Number(x.amount||0),0);
 document.getElementById('business-account-charges').textContent=money(charges);
 document.getElementById('business-account-payments').textContent=money(payments);
 document.getElementById('business-account-balance').textContent=money(charges-payments);
 const fromDate=fromValue?new Date(fromValue+'T00:00:00'):null;
 const toDate=toValue?new Date(toValue+'T23:59:59.999'):null;
 const rows=allRows.filter(x=>{const d=new Date(x.occurred_at);return (!fromDate||d>=fromDate)&&(!toDate||d<=toDate)});
 history.innerHTML=rows.length?'<div class="collection-table-wrap"><table class="collection-table"><thead><tr><th>Tarih</th><th>İşlem</th><th>Açıklama</th><th>Tutar</th></tr></thead><tbody>'+rows.map(x=>'<tr><td>'+new Date(x.occurred_at).toLocaleString('tr-TR')+'</td><td>'+(x.entry_type==='charge'?'Borç':'Tahsilat')+'</td><td>'+esc(x.description||'—')+'</td><td>'+(x.entry_type==='charge'?'+':'−')+money(x.amount)+'</td></tr>').join('')+'</tbody></table></div>':'<p>Seçilen tarih aralığında cari hareket bulunmuyor.</p>';
}
async function openBusinessAccounts(){
 const panel=document.getElementById('finance-overlay');panel.hidden=false;document.body.classList.add('finance-open');
 const inner=panel.querySelector('.finance-overlay-inner');
 inner.querySelectorAll(':scope > .collection-summary,:scope > .admin-card').forEach(el=>{el.hidden=el.id!=='business-accounts-section'});
 const today=new Date().toISOString().slice(0,10);
 const dateInput=document.getElementById('business-payment-date');if(!dateInput.value)dateInput.value=today;
 try{await loadBusinessAccountOptions();await loadBusinessAccount()}catch(e){notify('İşletme cari hesapları yüklenemedi: '+e.message)}
}
const paymentForm=document.getElementById('business-payment-form');
paymentForm?.addEventListener('submit',async e=>{
 e.preventDefault();
 const businessId=document.getElementById('business-account-select').value;
 const amount=Number(document.getElementById('business-payment-amount').value);
 const dateValue=document.getElementById('business-payment-date').value;
 const note=document.getElementById('business-payment-note').value.trim();
 const status=document.getElementById('business-payment-status');
 if(!businessId){status.textContent='Önce işletme seçin.';return}
 if(!Number.isFinite(amount)||amount<=0||!dateValue){status.textContent='Tahsilat tutarı ve tarihini kontrol edin.';return}
 const button=paymentForm.querySelector('button[type="submit"]');button.disabled=true;button.textContent='Kaydediliyor…';status.textContent='Tahsilat kaydediliyor…';
 try{
  const {error}=await client.rpc('admin_record_business_payment',{p_business_id:businessId,p_amount:amount,p_note:note,p_paid_at:new Date(dateValue+'T12:00:00').toISOString()});
  if(error)throw error;
  paymentForm.reset();document.getElementById('business-payment-date').value=new Date().toISOString().slice(0,10);
  status.textContent='Tahsilat başarıyla kaydedildi.';notify('İşletme tahsilatı kaydedildi.');await loadBusinessAccount();
 }catch(error){status.textContent='Kaydedilemedi: '+(error?.message||String(error))+' — Supabase SQL dosyasını çalıştırdığınızdan emin olun.';notify(status.textContent)}
 finally{button.disabled=false;button.textContent='Tahsilatı kaydet'}
});
document.getElementById('business-account-select').addEventListener('change',()=>loadBusinessAccount().catch(e=>notify(e.message)));
document.getElementById('business-account-from').addEventListener('change',()=>loadBusinessAccount().catch(e=>notify(e.message)));
document.getElementById('business-account-to').addEventListener('change',()=>loadBusinessAccount().catch(e=>notify(e.message)));
document.getElementById('refresh-business-accounts').addEventListener('click',()=>loadBusinessAccountOptions().then(loadBusinessAccount).then(()=>notify('Cari hesaplar yenilendi.')).catch(e=>notify(e.message)));

const pricingForm=document.getElementById('pricing-form');
const pricingStatus=document.getElementById('pricing-status');
pricingForm?.addEventListener('submit',async e=>{
 e.preventDefault();
 const button=pricingForm.querySelector('button[type="submit"]');
 const val=id=>Number(document.getElementById(id)?.value);
 const values=['pricing-business','pricing-courier','pricing-included-km','pricing-business-extra','pricing-courier-extra'].map(val);
 if(values.some(x=>!Number.isFinite(x)||x<0)){
  const msg='Tüm fiyat ve kilometre alanlarını kontrol edin.';
  if(pricingStatus)pricingStatus.textContent=msg;
  notify(msg);return;
 }
 button.disabled=true;button.textContent='Kaydediliyor…';
 if(pricingStatus)pricingStatus.textContent='Fiyatlar kaydediliyor…';
 try{
  const {error}=await client.rpc('admin_update_motomax_pricing',{
   p_business_base_fee:values[0],p_courier_base_fee:values[1],p_included_km:values[2],
   p_business_extra_km_fee:values[3],p_courier_extra_km_fee:values[4]
  });
  if(error)throw error;
  const msg='Genel paket fiyatları başarıyla kaydedildi.';
  if(pricingStatus)pricingStatus.textContent=msg;
  notify(msg);
  await loadAccounting();
 }catch(error){
  const msg='Kaydedilemedi: '+(error?.message||String(error))+' — Supabase SQL Editor bölümünde supabase/motomax-pricing.sql dosyasının tamamını çalıştırın.';
  if(pricingStatus)pricingStatus.textContent=msg;
  notify(msg);
 }finally{
  button.disabled=false;button.textContent='Genel fiyatları kaydet';
 }
});
document.getElementById('refresh-accounting').addEventListener('click',()=>loadAccounting().catch(e=>notify(e.message)));
document.getElementById('payout-courier-select').addEventListener('change',()=>loadCourierPayout().catch(e=>notify('Hakedişler yüklenemedi: '+e.message)));
document.getElementById('payout-date').addEventListener('change',()=>loadCourierPayout().catch(e=>notify('Hakedişler yüklenemedi: '+e.message)));
document.getElementById('refresh-courier-payouts').addEventListener('click',()=>loadCourierOptions().then(()=>loadCourierPayout()).then(()=>notify('Kurye hakedişleri yenilendi.')).catch(e=>notify(e.message)));
document.getElementById('refresh-collections').addEventListener('click',()=>Promise.all([loadCollections(),loadAccounting()]).then(()=>notify('Tahsilatlar güncellendi.')).catch(e=>notify(e.message)));

window.openFinancePanel=async function(){const panel=document.getElementById('finance-overlay');panel.hidden=false;document.body.classList.add('finance-open');try{await Promise.all([loadCollections(),loadAccounting(),loadCourierOptions()])}catch(e){notify('Muhasebe yüklenemedi: '+e.message)}};
window.openBusinessAccounts=openBusinessAccounts;
window.openCourierPayouts=async function(){
 const dateInput=document.getElementById('payout-date');if(!dateInput.value){const now=new Date();dateInput.value=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')}
 const panel=document.getElementById('finance-overlay');
 panel.hidden=false;document.body.classList.add('finance-open');
 const inner=panel.querySelector('.finance-overlay-inner');
 inner.querySelectorAll(':scope > .collection-summary,:scope > .admin-card').forEach(el=>{el.hidden=el.id!=='courier-payouts-section'&&el.id!=='business-accounts-section'});
 try{await loadCourierOptions();await loadCourierPayout()}catch(e){notify('Kurye hakedişleri yüklenemedi: '+e.message)}
};
window.showFinanceOverview=function(){
 const panel=document.getElementById('finance-overlay');
 const inner=panel.querySelector('.finance-overlay-inner');
 inner.querySelectorAll(':scope > .collection-summary,:scope > .admin-card').forEach(el=>el.hidden=false);
};
document.getElementById('close-finance').addEventListener('click',()=>{document.getElementById('finance-overlay').hidden=true;document.body.classList.remove('finance-open')});

})();
