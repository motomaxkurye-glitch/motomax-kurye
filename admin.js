const toast=document.getElementById('toast');
const client=window.supabase?.createClient(window.MOTOMAX_SUPABASE_URL,window.MOTOMAX_SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
function notify(m){toast.textContent=m;toast.classList.add('show');clearTimeout(notify.timer);notify.timer=setTimeout(()=>toast.classList.remove('show'),3500)}
function statusText(s){return ({new:'Yeni',assigned:'Kurye atandı',picked_up:'Kurye aldı',delivered:'Teslim edildi',cancelled:'İptal'})[s]||s}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function guard(){if(!client){location.href='index.html';return null}const {data:{session}}=await client.auth.getSession();if(!session){location.href='index.html';return null}const {data:p,error}=await client.from('profiles').select('full_name,role,status').eq('id',session.user.id).single();if(error||p.role!=='admin'||p.status!=='approved'){await client.auth.signOut();location.href='index.html';return null}document.getElementById('admin-name').textContent=p.full_name||'Yönetici';return session}
async function load(){
 const {data:pending,error:e1}=await client.from('profiles').select('id,full_name,phone,role,created_at').eq('status','pending').order('created_at');
 if(e1)throw e1;
 const {data:couriers,error:e2}=await client.from('profiles').select('id,full_name,phone').eq('role','courier').eq('status','approved');
 if(e2)throw e2;
 const {data:orders,error:e3}=await client.from('orders').select('id,order_number,customer_name,customer_phone,pickup_address,delivery_address,status,courier_id,created_at').order('created_at',{ascending:false}).limit(100);
 if(e3)throw e3;
 document.getElementById('pending-count').textContent=pending.length;
 document.getElementById('courier-count').textContent=couriers.length;
 document.getElementById('new-order-count').textContent=orders.filter(o=>o.status==='new').length;
 document.getElementById('delivered-count').textContent=orders.filter(o=>o.status==='delivered').length;
 const bizIds=[...new Set(orders.map(o=>o.business_id).filter(Boolean))];
 const {data:businesses}=await client.from('businesses').select('id,business_name').in('id',bizIds.length?bizIds:['00000000-0000-0000-0000-000000000000']);
 const businessMap=Object.fromEntries((businesses||[]).map(b=>[b.id,b.business_name]));
 document.getElementById('application-list').innerHTML=pending.length?pending.map(p=>'<article class="application"><div class="applicant-icon">'+(p.role==='courier'?'K':'İ')+'</div><div class="applicant-info"><b>'+esc(p.full_name)+'</b><span>'+ (p.role==='courier'?'Kurye':'İşletme')+' · '+esc(p.phone)+'</span><small>'+new Date(p.created_at).toLocaleDateString('tr-TR')+'</small></div><div class="app-actions"><button class="approve" data-review="approved" data-id="'+p.id+'">Onayla</button><button class="reject" data-review="rejected" data-id="'+p.id+'">Reddet</button></div></article>').join(''):'<p>Bekleyen başvuru bulunmuyor.</p>';
 const fresh=orders.filter(o=>o.status==='new');
 document.getElementById('assignment-list').innerHTML=fresh.length?fresh.map(o=>'<article class="application"><div class="applicant-info"><b>#MX-'+o.order_number+' · '+esc(o.customer_name)+'</b><span>Alış: '+esc(o.pickup_address)+'</span><small>Teslimat: '+esc(o.delivery_address)+'</small></div><div class="app-actions"><select aria-label="Kurye seç" id="courier-'+o.id+'"><option value="">Kurye seçin</option>'+couriers.map(c=>'<option value="'+c.id+'">'+esc(c.full_name)+' · '+esc(c.phone)+'</option>').join('')+'</select><button class="approve" data-assign="'+o.id+'">Ata</button></div></article>').join(''):'<p>Kurye atanmayı bekleyen sipariş yok.</p>';
 document.getElementById('all-orders').innerHTML=orders.length?orders.map(o=>'<div class="order-row"><span class="order-number">#MX-'+o.order_number+'</span><span>'+esc(o.customer_name)+' · '+esc(o.delivery_address)+'</span><b class="status">'+statusText(o.status)+'</b></div>').join(''):'<p>Henüz sipariş bulunmuyor.</p>';
}
document.getElementById('application-list').addEventListener('click',async e=>{const b=e.target.closest('[data-review]');if(!b)return;b.disabled=true;const {error}=await client.rpc('admin_review_application',{p_profile_id:b.dataset.id,p_decision:b.dataset.review});if(error){notify(error.message);b.disabled=false;return}notify('Başvuru kararı kaydedildi.');await load()});
document.getElementById('assignment-list').addEventListener('click',async e=>{const b=e.target.closest('[data-assign]');if(!b)return;const select=document.getElementById('courier-'+b.dataset.assign);if(!select.value){notify('Önce kurye seçin.');return}b.disabled=true;const {error}=await client.rpc('admin_assign_courier',{p_order_id:b.dataset.assign,p_courier_id:select.value});if(error){notify(error.message);b.disabled=false;return}notify('Kurye siparişe atandı.');await load()});
document.getElementById('refresh').addEventListener('click',()=>load().catch(e=>notify(e.message)));
document.getElementById('logout').addEventListener('click',async()=>{await client.auth.signOut();location.href='index.html'});
(async()=>{try{await guard();if(client)await load()}catch(e){notify('Veriler yüklenemedi: '+e.message)}})();