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
  notify.timer = window.setTimeout(()=>toast.classList.remove('show'),3200);
}

tabs.forEach(tab=>tab.addEventListener('click',()=>{
  tabs.forEach(item=>item.classList.toggle('active',item===tab));
  const register = tab.dataset.mode === 'register';
  loginForm.classList.toggle('hidden',register);
  registerForm.classList.toggle('hidden',!register);
}));

typeSelect.addEventListener('change',()=>{
  businessFields.classList.toggle('hidden',typeSelect.value!=='İşletme');
});

loginForm.addEventListener('submit',event=>{
  event.preventDefault();
  notify('Giriş sistemi henüz kurulmadı. Önce güvenli sunucu bağlantısı eklenecek.');
});

registerForm.addEventListener('submit',event=>{
  event.preventDefault();
  if(typeSelect.value==='İşletme' && (!document.getElementById('business-name').value.trim() || !document.getElementById('business-address').value.trim())){
    notify('İşletme adı ve adresini doldurun.');
    return;
  }
  notify('Ekran taslağı hazır. Başvuruları kaydetmek için sunucu bağlantısı gerekiyor.');
});