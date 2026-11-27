const toast=document.getElementById('toast');
const list=document.querySelector('.courier-card');
function notice(message){toast.textContent=message;toast.classList.add('show');clearTimeout(notice.timer);notice.timer=setTimeout(()=>toast.classList.remove('show'),3000)}
list.addEventListener('click',event=>{
 const button=event.target.closest('button[data-action]');
 if(!button)return;
 const task=button.closest('.task');
 const action=button.dataset.action;
 if(action==='pickup'){
  button.dataset.action='deliver';
  button.textContent='Teslim edildi';
  button.classList.add('secondary');
  task.querySelector('.status').textContent='Kurye teslim aldı';
  task.querySelector('.status').className='status onway';
  notice('Sipariş alındı olarak işaretlendi (önizleme).');
 }else{
  task.remove();
  const count=document.querySelectorAll('.task').length;
  document.getElementById('active-count').textContent=count;
  if(count===0)document.getElementById('empty-tasks').classList.remove('hidden');
  notice('Teslimat tamamlandı (önizleme).');
 }
});