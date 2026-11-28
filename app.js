function normalizePhone(value){
  const digits=String(value||'').replace(/\D/g,'');
  if(/^05\d{9}$/.test(digits)) return '+9'+digits;
  if(/^5\d{9}$/.test(digits)) return '+90'+digits;
  if(/^905\d{9}$/.test(digits)) return '+'+digits;
  if(/^\+905\d{9}$/.test(String(value||'').replace(/[\s()-]/g,''))) return String(value).replace(/[\s()-]/g,'');
  return null;
}

const tabs = document.querySelectorAll('.tab');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const otpForm = document.getElementById('otp-form');
let pendingPhone = null;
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
  const phone = normalizePhone(document.getElementById('login-phone').value);
  const password = document.getElementById('login-password').value;
  if(!phone){notify('Telefon numarasını 05xxxxxxxxx biçiminde girin.');return;}
  const {data,error} = await client.auth.signInWithPassword({phone,password});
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
  const phoneInput = document.getElementById('reg-phone').value.trim();
  const phone = normalizePhone(phoneInput);
  const password = document.getElementById('reg-password').value;
  const businessName = document.getElementById('business-name').value.trim();
  const businessAddress = document.getElementById('business-address').value.trim();
  if(!phone){notify('Telefon numarasını 05xxxxxxxxx biçiminde girin.');return;}
  const normalizedPhone = phone;
  const metadata = {
    account_type: role,
    full_name: fullName,
    phone: normalizedPhone,
    business_name: role === 'business' ? businessName : null,
    business_address: role === 'business' ? businessAddress : null
  };
  const {data,error} = await client.auth.signUp({
    phone,password,options:{data:metadata}
  });
  if(error){notify('Başvuru oluşturulamadı: '+error.message);return;}
  pendingPhone = phone;
  registerForm.reset();
  typeSelect.value='business';
  businessFields.classList.remove('hidden');
  document.getElementById('business-name').required=true;
  document.getElementById('business-address').required=true;
  tabs.forEach(item=>item.classList.toggle('active',item.dataset.mode==='login'));
  loginForm.classList.remove('hidden');
  registerForm.classList.add('hidden');
  if(data.session){
    pendingPhone=null;
    notify('Başvurunuz alındı. Yönetici onayından sonra giriş yapabilirsiniz.');
  }else{
    loginForm.classList.add('hidden');
    otpForm.classList.remove('hidden');
    notify('SMS doğrulama kodu gönderildi.');
  }
});

document.getElementById('business-name').required = true;
document.getElementById('business-address').required = true;


otpForm.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!client||!pendingPhone){notify('Doğrulama oturumu bulunamadı. Yeniden başvuru oluşturun.');return;}
  const token=document.getElementById('otp-code').value.trim();
  if(!/^\\d{6}$/.test(token)){notify('6 haneli SMS kodunu girin.');return;}
  const {data,error}=await client.auth.verifyOtp({phone:pendingPhone,token,type:'sms'});
  if(error){notify('Telefon doğrulanamadı: '+error.message);return;}
  otpForm.classList.add('hidden');
  loginForm.classList.remove('hidden');
  pendingPhone=null;
  otpForm.reset();
  if(data.user){
    const {data:profileData,error:profileError}=await client.from('profiles').select('status').eq('id',data.user.id).single();
    if(profileError){notify('Telefon doğrulandı ancak başvuru durumu okunamadı.');return;}
    await client.auth.signOut();
    notify(profileData.status==='approved'?'Telefon doğrulandı. Artık telefon ve şifrenizle giriş yapabilirsiniz.':'Telefon doğrulandı. Yönetici onayından sonra telefon ve şifrenizle giriş yapabilirsiniz.');
  }
});
