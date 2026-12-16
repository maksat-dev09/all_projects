let apps = [];
const cards = document.getElementById("cards");
const search = document.getElementById("search");
const category = document.getElementById("category");
const sort = document.getElementById("sort");
const modal = document.getElementById("modal");

async function init(){
  const response = await fetch("/api/apps");
  apps = await response.json();
  const categories = [...new Set(apps.map(a=>a.category))].sort((a,b)=>a.localeCompare(b,"ru"));
  categories.forEach(c=>{const o=document.createElement("option");o.value=c;o.textContent=c;category.append(o)});
  document.getElementById("total").textContent=apps.length;
  document.getElementById("categories").textContent=categories.length;
  render();
}
function render(){
  const q=search.value.trim().toLocaleLowerCase("ru");
  let list=apps.filter(a=>(!category.value||a.category===category.value)&&
    (String(a.id).includes(q)||a.name.toLocaleLowerCase("ru").includes(q)||a.description.toLocaleLowerCase("ru").includes(q)||a.category.toLocaleLowerCase("ru").includes(q)));
  if(sort.value==="desc") list.sort((a,b)=>b.id-a.id);
  else if(sort.value==="name") list.sort((a,b)=>a.name.localeCompare(b.name,"ru"));
  else list.sort((a,b)=>a.id-b.id);
  cards.innerHTML="";
  list.forEach(a=>{
    const el=document.createElement("article");el.className="card";el.tabIndex=0;el.setAttribute("role","link");
    el.innerHTML=`<div class="card-top"><span class="num">APP / ${String(a.id).padStart(3,"0")}</span><span class="tag"></span></div><h3></h3><p></p><span class="more">Открыть официальный сайт ↗</span>`;
    el.querySelector(".tag").textContent=a.category;
    el.querySelector("h3").textContent=a.name;
    el.querySelector("p").textContent=a.description;
    const visit=()=>window.open(a.url,"_blank","noopener,noreferrer");
    el.addEventListener("click",visit);
    el.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();visit()}});
    cards.append(el);
  });
  document.getElementById("resultCount").textContent=`Показано ${list.length} из ${apps.length} приложений`;
  document.getElementById("empty").hidden=list.length!==0;
}
[search,category,sort].forEach(el=>el.addEventListener("input",render));
init();
