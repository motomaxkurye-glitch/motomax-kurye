const form=document.getElementById('order-form');
const toast=document.getElementById('toast');
form.addEventListener('submit',event=>{
 event.preventDefault();
 toast.textContent='Sipariş formu hazır. Gerçek sipariş kaydı için sunucu bağlantısı kurulması gerekiyor.';
 toast.classList.add('show');
 clearTimeout(window.toastTimer);
 window.toastTimer=setTimeout(()=>toast.classList.remove('show'),3500);
});