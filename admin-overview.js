(()=>{'use strict';
const $=id=>document.getElementById(id), money=n=>Number.isFinite(n)?n.toLocaleString('tr-TR',{style:'currency',currency:'TRY'}):'Veri yok';
const localDate=d=>{const x=new Date(d);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')};
const val=(o,keys)=>{for(const k of keys)if(o?.[k]!==undefined&&o[k]!==null&&o[k]!=='')return o[k];return null};
const fmtDuration=m=>m==null?'Veri yok':m<60?Math.round(m)+' dk':Math.floor(m/60)+' sa '+Math.round(m%60)+' dk';
let allOrders=[],presence=[],businesses=[];
function status(o){return String(o.status||'').toLowerCase()}
function amount(o){const v=val(o,['total_amount','price','amount','delivery_fee','order_amount','total_price']);const n=Number(v);return Number.isFinite(n)?n:null}
function businessId(o){return val(o,['business_id','sender_business_id','store_id'])}
function address(o){return String(val(o,['delivery_address','pickup_address','address','district','region'])||'')}
function render(){
 const date=$('ops-date').value,region=$('ops-region').value,biz=$('ops-business').value,st=$('ops-status').value;
 let rows=allOrders.filter(o=>date?localDate(o.created_at)===date:true);
 if(region!=='all')rows=rows.filter(o=>(address(o)+' '+String(o.pickup_address||'')).toLocaleLowerCase('tr-TR').includes(region.toLocaleLowerCase('tr-TR')));
 if(biz!=='all')rows=rows.filter(o=>String(businessId(o)||'')===biz);
 if(st!=='all')rows=rows.filter(o=>status(o)===st);
 const count=s=>rows.filter(o=>status(o)===s).length, delivered=count('delivered'),cancelled=count('cancelled');
 $('ops-total').textContent=rows.length;$('ops-new').textContent=count('new');$('ops-assigned').textContent=count('assigned');$('ops-road').textContent=count('picked_up');$('ops-delivered').textContent=delivered;$('ops-cancelled').textContent=cancelled;
 $('ops-success').textContent=rows.length?Math.round(delivered/rows.length*100)+'%':'—';
 const durations=rows.filter(o=>status(o)==='delivered').map(o=>{const a=val(o,['created_at']),b=val(o,['delivered_at','completed_at']);return a&&b?(new Date(b)-new Date(a))/60000:null}).filter(n=>n!==null&&n>=0&&n<1440);
 $('ops-average').textContent=durations.length?fmtDuration(durations.reduce((a,b)=>a+b,0)/durations.length):'Veri yok';
 const now=Date.now(),active=presence.filter(p=>p.is_online&&p.updated_at&&now-new Date(p.updated_at).getTime()<120000);
 $('ops-active').textContent=active.length;$('ops-available').textContent=active.length;
 const amounts=rows.map(amount).filter(v=>v!==null),revenue=amounts.reduce((a,b)=>a+b,0);
 $('ops-revenue').textContent=amounts.length?money(revenue):'Veri yok';
 const courierAmounts=rows.map(o=>val(o,['courier_payout','courier_fee','courier_earning','payout_amount'])).map(Number).filter(Number.isFinite);
 $('ops-payout').textContent=courierAmounts.length?money(courierAmounts.reduce((a,b)=>a+b,0)):'Veri yok';
 const collected=rows.filter(o=>['paid','collected','completed','success'].includes(String(val(o,['payment_status','collection_status'])||'').toLowerCase()));
 const pending=rows.filter(o=>{const p=String(val(o,['payment_status','collection_status'])||'').toLowerCase();return p&&['pending','unpaid','failed','waiting'].includes(p)});
 $('ops-collected').textContent=collected.length?money(collected.map(amount).filter(v=>v!==null).reduce((a,b)=>a+b,0)):'Veri yok';
 $('ops-uncollected').textContent=pending.length?money(pending.map(amount).filter(v=>v!==null).reduce((a,b)=>a+b,0)):'Veri yok';
 $('ops-finance-note').textContent='Ciro ve hakediş için siparişlerde tutar alanı bulunmalıdır. Tahsilat alanı yoksa veri uydurulmaz.';
 const cutoff=Date.now()-45*60000,alerts=[];
 rows.filter(o=>status(o)==='new'&&!o.courier_id).forEach(o=>alerts.push(['Atanmamış sipariş','#'+(o.order_number||o.id)+' · Kurye ataması bekliyor']));
 rows.filter(o=>!['delivered','cancelled'].includes(status(o))&&new Date(o.created_at).getTime()<cutoff).forEach(o=>alerts.push(['Gecikme kontrolü','#'+(o.order_number||o.id)+' · 45 dakikadan uzun süredir açık']));
 rows.filter(o=>String(val(o,['payment_status','collection_status'])||'').toLowerCase()==='failed').forEach(o=>alerts.push(['Başarısız ödeme','#'+(o.order_number||o.id)+' · Ödeme kontrolü gerekli']));
 $('ops-alert-count').textContent=alerts.length+' uyarı';
 $('ops-alerts').innerHTML=alerts.length?alerts.slice(0,12).map(a=>'<div class="ops-alert"><b>'+a[0]+'</b>'+a[1]+'</div>').join(''):'<div class="ops-alert ok"><b>Kritik uyarı yok</b>Seçilen filtrelerde sorun bulunamadı.</div>';
 $('ops-updated').textContent='Son güncelleme: '+new Date().toLocaleTimeString('tr-TR');
}
async function refresh(){
 const client=window.supabase?.createClient(window.MOTOMAX_SUPABASE_URL,window.MOTOMAX_SUPABASE_ANON_KEY);
 if(!client){$('ops-alerts').textContent='Veritabanı bağlantısı bulunamadı.';return}
 const [o,p,b]=await Promise.all([
 client.from('orders').select('*').order('created_at',{ascending:false}).limit(5000),
 client.from('courier_presence').select('courier_id,is_online,updated_at'),
 client.from('businesses').select('*').limit(1000)
 ]);
 if(o.error)throw o.error;allOrders=o.data||[];presence=p.error?[]:(p.data||[]);businesses=b.error?[]:(b.data||[]);
 const regions=[...new Set(allOrders.flatMap(x=>[x.district,x.region]).filter(Boolean).map(String))].sort((a,b)=>a.localeCompare(b,'tr'));
 const regionSelect=$('ops-region'),oldRegion=regionSelect.value;regionSelect.innerHTML='<option value="all">Tüm bölgeler</option>'+regions.map(x=>'<option>'+x.replace(/[&<>"]/g,'')+'</option>').join('');if(regions.includes(oldRegion))regionSelect.value=oldRegion;
 const bizSelect=$('ops-business'),oldBiz=bizSelect.value;bizSelect.innerHTML='<option value="all">Tüm işletmeler</option>'+businesses.map(x=>'<option value="'+String(x.id).replace(/"/g,'')+'">'+String(x.business_name||x.name||'İşletme').replace(/[&<>"]/g,'')+'</option>').join('');if(oldBiz!=='all')bizSelect.value=oldBiz;
 render();
}
$('ops-date').value=localDate(new Date());
['ops-date','ops-region','ops-business','ops-status'].forEach(id=>$(id).addEventListener('change',render));
$('ops-refresh').addEventListener('click',()=>refresh().catch(e=>{$('ops-alerts').textContent='Güncelleme başarısız: '+e.message}));
document.addEventListener('DOMContentLoaded',()=>{refresh().catch(e=>{$('ops-alerts').textContent='Operasyon verileri yüklenemedi: '+e.message})});
setTimeout(()=>refresh().catch(()=>{}),1800);
setInterval(()=>refresh().catch(()=>{}),60000);
})();