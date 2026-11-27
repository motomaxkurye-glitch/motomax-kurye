const tabs = document.querySelectorAll('.tab');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const typeSelect = document.getElementById('account-type');
const businessFields = document.getElementById('business-fields');
const toast = document.getElementById('toast');

function notify(message){
  toast.textContent = message;
  toast.classList.add('show');
  window.clearTimeout(notify.timer);
  notify.timer = window.setTimeout(()=>toast.classList.remove('show'),4500);
}

const configReady =
  window.MOTOMAX_SUPABASE_URL &&
  window.MOTOMAX_SUPABASE_ANON_KEY &&
  !window.MOTOMAX_SUPABASE_URL.includes('BURAYA') &&
  !window.MOTOMAX_SUPABASE_ANON_KEY.includes('BURAYA');

const client = configReady && window.supabase
  ? window.supabase.createClient(window.MOTOMAX_SUPABASE_URL, window.MOTOMAX_SUPABASE_ANON_KEY, {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}})
  : null;

tabs.forEach(tab=>tab.addEventListener('click',()=>{
  tabs.forEach(item=>item.classList.toggle('active',item===tab));
  const register = tab.dataset.mode === 'register';
  loginForm.classList.toggle('hidden',register);
  registerForm.classList.toggle('hidden',!register);
}));

typeSelect.addEventListener('change',()=>{
  const isBusiness = typeSelect.value === 'business';
  businessFields.classList.toggle('hidden',!isBusiness);
  document.getElementById('business-name').required = isBusiness;
  document.getElementById('business-address').required = isBusiness;
});

loginForm.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!client){notify('Supabase bağlantısı henüz tamamlanmadı. supabase-config.js dosyasına proje bilgilerinizi ekleyin.');return;}
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const {data,error} = await client.auth.signInWithPassword({email,password});
  if(error){notify('Giriş yapılamadı: '+error.message);return;}
  const {data:profileData,error:profileError} = await client
    .from('profiles').select('role,status').eq('id',data.user.id).single();
  if(profileError){await client.auth.signOut();notify('Hesap bilgileri alınamadı. Yöneticiyle iletişime geçin.');return;}
  if(profileData.status !== 'approved'){
    await client.auth.signOut();
    notify(profileData.status === 'rejected' ? 'Başvurunuz reddedilmiş. Yöneticiyle iletişime geçin.' : 'Başvurunuz henüz yönetici tarafından onaylanmadı.');
    return;
  }
  if(profileData.role === 'business') window.location.href='business.html';
  else if(profileData.role === 'courier') window.location.href='courier.html';
  else if(profileData.role === 'admin') window.location.href='admin.html';
  else {await client.auth.signOut();notify('Bu hesap türü için erişim tanımlı değil.');}
});

registerForm.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!client){notify('Supabase bağlantısı henüz tamamlanmadı. supabase-config.js dosyasına proje bilgilerinizi ekleyin.');return;}
  const role = typeSelect.value;
  const fullName = document.getElementById('full-name').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const phone = document.getElementById('reg-phone').value.trim();
  const password = document.getElementById('reg-password').value;
  const businessName = document.getElementById('business-name').value.trim();
  const businessAddress = document.getElementById('business-address').value.trim();
  if(!/^05\d{9}$/.test(phone.replace(/\s|-/g,''))){notify('Telefon numarasını 05xxxxxxxxx biçiminde girin.');return;}
  const normalizedPhone = phone.replace(/\s|-/g,'');
  const metadata = {
    account_type: role,
    full_name: fullName,
    phone: normalizedPhone,
    business_name: role === 'business' ? businessName : null,
    business_address: role === 'business' ? businessAddress : null
  };
  const {data,error} = await client.auth.signUp({
    email,password,options:{data:metadata}
  });
  if(error){notify('Başvuru oluşturulamadı: '+error.message);return;}
  registerForm.reset();
  typeSelect.value='business';
  businessFields.classList.remove('hidden');
  document.getElementById('business-name').required=true;
  document.getElementById('business-address').required=true;
  tabs.forEach(item=>item.classList.toggle('active',item.dataset.mode==='login'));
  loginForm.classList.remove('hidden');
  registerForm.classList.add('hidden');
  notify(data.session
    ? 'Başvurunuz alındı. Yönetici onayından sonra giriş yapabilirsiniz.'
    : 'Başvurunuz oluşturuldu. E-posta doğrulaması açıksa gelen kutunuzu kontrol edin; ardından yönetici onayını bekleyin.');
});

document.getElementById('business-name').required = true;
document.getElementById('business-address').required = true;
