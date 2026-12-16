(()=>{
  const $=s=>document.querySelector(s),data=window.PH_DATA,marks=['','purple','orange','green'];
  const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  [...new Set(data.practices.map(x=>x.category))].forEach(c=>{const o=document.createElement('option');o.value=c;o.textContent=c;$('#category-filter').append(o)});
  function renderJobs(){
    const items=PH_SEARCH.filter(data.practices,$('#practice-search').value,$('#category-filter').value,$('#format-filter').value);
    $('#job-list').innerHTML=items.length?items.slice(0,8).map((j,i)=>`<article class="job-card"><div class="company-mark ${marks[i%4]}">${esc(data.companies.find(c=>c.name===j.company)?.initials||'PH')}</div><div class="job-info"><h3>${esc(j.title)}</h3><div class="job-sub">${esc(j.company)} · ${esc(j.city)} · ${esc(j.duration)}</div><p class="job-description">${esc(j.description)}</p><div class="job-tags"><span class="tag">${esc(j.category)}</span><span class="tag">${esc(j.format)}</span><span class="tag">Требования: ${esc(j.requirements)}</span></div></div><div class="job-apply"><span class="job-pay">${esc(j.pay)}</span><button data-apply="${esc(j.id)}">Подробнее / отклик →</button></div></article>`).join(''):'<div class="empty-filter">По этому запросу практик не найдено. Попробуй изменить фильтры.</div>';
  }
  $('#practice-search').addEventListener('input',renderJobs);$('#category-filter').addEventListener('change',renderJobs);$('#format-filter').addEventListener('change',renderJobs);
  $('#job-list').addEventListener('click',e=>{const b=e.target.closest('[data-apply]');if(b){const p=data.practices.find(x=>x.id===b.dataset.apply);PH_APPLICATIONS.open(p)}});renderJobs();
  $('#company-grid').innerHTML=data.companies.map((c,i)=>`<article class="company-card"><div class="company-mark ${marks[i%4]}">${esc(c.initials)}</div><b>${esc(c.name)}</b><small>${esc(c.area)} · ${esc(c.city)} · ${esc(c.openings)} мест</small><p class="company-description">${esc(c.desc)}</p></article>`).join('');
  $('#program-preview').innerHTML=PH_PROGRAMS.slice(0,10).map(x=>`<a class="program-tile" href="projects/catalog.html"><span class="program-icon">${x.icon}</span><b>${esc(x.name)}</b><small>${esc(x.category)}</small></a>`).join('');
  $('#menu-toggle').addEventListener('click',()=>$('.nav').classList.toggle('open'));$('.nav').addEventListener('click',e=>{if(e.target.closest('a'))$('.nav').classList.remove('open')});
  document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('#practice-search').focus()}});
})();
