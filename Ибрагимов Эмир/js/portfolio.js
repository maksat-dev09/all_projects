(()=>{
  const key='ph-portfolio-v1',form=document.querySelector('#portfolio-form'),root=document.querySelector('#portfolio-list');
  const read=()=>{try{return JSON.parse(localStorage.getItem(key)||'[]')}catch{return []}};
  const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeUrl=raw=>{try{const u=new URL(raw);return ['http:','https:'].includes(u.protocol)?u.href:''}catch{return ''}};
  function render(){root.innerHTML=read().map(p=>{const url=safeUrl(p.url),image=safeUrl(p.image);return `<article class="portfolio-item">${image?`<img class="portfolio-thumb" src="${esc(image)}" alt="Обложка проекта ${esc(p.title)}" loading="lazy">`:''}<div class="portfolio-copy"><b>${esc(p.title)}</b><small>${esc(p.technologies)} · ${esc(p.description)}</small></div>${url?`<a href="${esc(url)}" target="_blank" rel="noopener">Открыть ↗</a>`:''}<button class="delete-item" data-id="${esc(p.id)}" aria-label="Удалить проект">×</button></article>`}).join('')}
  form.addEventListener('submit',e=>{e.preventDefault();const p=Object.fromEntries(new FormData(form));p.id=crypto.randomUUID?.()||String(Date.now());const list=read();list.unshift(p);localStorage.setItem(key,JSON.stringify(list));form.reset();render()});
  root.addEventListener('click',e=>{const b=e.target.closest('[data-id]');if(!b)return;localStorage.setItem(key,JSON.stringify(read().filter(x=>x.id!==b.dataset.id)));render()});render();
})();
