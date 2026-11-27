const list=document.getElementById('application-list');
const toast=document.getElementById('toast');
function showToast(message){toast.textContent=message;toast.classList.add('show');clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>toast.classList.remove('show'),3000)}
list.addEventListener('click',event=>{
 const button=event.target.closest('button[data-action]');
 if(!button)return;
 const card=button.closest('.application');
 const action=button.dataset.action;
 const name=card.querySelector('.applicant-info b').textContent;
 card.remove();
 const count=list.querySelectorAll('.application').length;
 document.getElementById('pending-count').textContent=count;
 document.getElementById('pending-pill').textContent=count+' başvuru';
 showToast(name+' için '+(action==='approve'?'onay':'ret')+' önizlemesi. Bu işlem henüz kaydedilmiyor.');
 if(count===0)list.innerHTML='<p class="demo-note">Örnek bekleyen başvuru kalmadı. Sayfayı yenilerseniz örnek kayıtlar geri gelir.</p>';
});