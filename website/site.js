const toggle=document.getElementById('menu-toggle');
const nav=document.getElementById('main-nav');
toggle?.addEventListener('click',()=>{
 const open=toggle.getAttribute('aria-expanded')!=='true';
 toggle.setAttribute('aria-expanded',String(open));
 toggle.setAttribute('aria-label',open?'Menüyü kapat':'Menüyü aç');
 nav?.classList.toggle('open',open);
});
nav?.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>{
 nav.classList.remove('open');
 toggle?.setAttribute('aria-expanded','false');
 toggle?.setAttribute('aria-label','Menüyü aç');
}));
const year=document.getElementById('year');
if(year)year.textContent=String(new Date().getFullYear());
const revealItems=document.querySelectorAll('.reveal');
if('IntersectionObserver'in window){
 const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
  if(entry.isIntersecting){entry.target.classList.add('is-visible');observer.unobserve(entry.target)}
 }),{threshold:.12});
 revealItems.forEach(item=>observer.observe(item));
}else revealItems.forEach(item=>item.classList.add('is-visible'));

document.querySelectorAll('[data-auth-mode]').forEach(link=>link.addEventListener('click',()=>{
 const mode=link.dataset.authMode;
 const type=document.getElementById('account-type');
 if(mode==='register'&&type&&link.dataset.accountType){
  type.value=link.dataset.accountType;
  type.dispatchEvent(new Event('change',{bubbles:true}));
 }
 document.querySelector('[data-mode="'+mode+'"]')?.click();
}));
