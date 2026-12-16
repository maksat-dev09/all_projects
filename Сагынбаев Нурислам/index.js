// Проекты. unit: на что тратится одна «единица помощи»
const PROJECTS = [
  {id:"winter", icon:"🧣", name:"Тёплая зима", goal:600000, raised:412000,
   text:"Тёплая одежда, одеяла и уголь для семей, у которых нет денег на отопление.",
   price:800, unit:["комплект тёплой одежды","комплекта тёплой одежды","комплектов тёплой одежды"]},
  {id:"school", icon:"🎒", name:"Школьный рюкзак", goal:360000, raised:198000,
   text:"Рюкзак, тетради и форма для детей из многодетных семей к началу учебного года.",
   price:1200, unit:["школьный набор","школьных набора","школьных наборов"]},
  {id:"shelter", icon:"🐕", name:"Приют для животных", goal:240000, raised:87000,
   text:"Корм, лечение и стерилизация для бездомных собак и кошек Бишкека.",
   price:600, unit:["мешок корма","мешка корма","мешков корма"]}
];
const AMOUNTS = [300, 500, 1000, 2000];
const YEAR_GOAL = PROJECTS.reduce((s, p) => s + p.goal, 0);
const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString("ru-RU") + " сом";
const plural = (n, f) => f[n % 10 === 1 && n % 100 !== 11 ? 0 : [2,3,4].includes(n % 10) && ![12,13,14].includes(n % 100) ? 1 : 2];

// Сохранённые пожертвования этого посетителя (только в браузере)
function load(){
  try { const s = JSON.parse(localStorage.getItem("raised")); if (s) PROJECTS.forEach(p => p.raised = s[p.id] ?? p.raised); } catch (_) {}
}
function save(){
  try { localStorage.setItem("raised", JSON.stringify(Object.fromEntries(PROJECTS.map(p => [p.id, p.raised])))); } catch (_) {}
}

function renderTotal(){
  const sum = PROJECTS.reduce((s, p) => s + p.raised, 0);
  $("total").textContent = fmt(sum);
  $("totalBar").style.width = Math.min(100, sum / YEAR_GOAL * 100) + "%";
  $("totalNote").textContent = `Цель года: ${fmt(YEAR_GOAL)}`;
}

function renderCards(){
  $("cards").innerHTML = PROJECTS.map(p => {
    const pct = Math.min(100, Math.round(p.raised / p.goal * 100));
    return `<article class="card">
      <div class="tag" aria-hidden="true">${p.icon}</div>
      <h3>${p.name}</h3><p>${p.text}</p>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <div class="nums"><span>${fmt(p.raised)}</span><span>${pct}% из ${fmt(p.goal)}</span></div>
      <button data-id="${p.id}">Поддержать проект</button>
    </article>`;
  }).join("");
}

// ---------- форма пожертвования ----------
let amount = 500;
$("project").innerHTML = PROJECTS.map(p => `<option value="${p.id}">${p.name}</option>`).join("");
$("amounts").innerHTML = AMOUNTS.map(a => `<button type="button" data-a="${a}">${fmt(a)}</button>`).join("");

function showImpact(){
  const p = PROJECTS.find(x => x.id === $("project").value);
  const n = Math.floor(amount / p.price);
  $("impact").textContent = amount < 50 ? "Минимальная сумма: 50 сом."
    : n >= 1 ? `${fmt(amount)} = ${n} ${plural(n, p.unit)}.${$("monthly").checked ? " Каждый месяц." : ""}`
    : `${fmt(amount)} войдут в общую сумму на «${p.name}». ${p.unit[0][0].toUpperCase() + p.unit[0].slice(1)} стоит ${fmt(p.price)}.`;
}
function setAmount(a){
  amount = a;
  document.querySelectorAll("#amounts button").forEach(b => b.classList.toggle("on", +b.dataset.a === a));
  showImpact();
}
$("amounts").onclick = e => { const b = e.target.closest("button"); if (b) { $("custom").value = ""; setAmount(+b.dataset.a); } };
$("custom").oninput = () => setAmount(+$("custom").value || 0);
$("project").onchange = showImpact;
$("monthly").onchange = showImpact;

$("cards").onclick = e => {
  const b = e.target.closest("button"); if (!b) return;
  $("project").value = b.dataset.id; showImpact();
  $("donate").scrollIntoView();
};

$("donateForm").onsubmit = e => {
  e.preventDefault();
  const msg = $("dmsg");
  if (amount < 50) { msg.className = "badmsg"; msg.textContent = "Введите сумму от 50 сом."; return; }
  const p = PROJECTS.find(x => x.id === $("project").value);
  p.raised += amount; save(); renderTotal(); renderCards();
  const name = $("dname").value.trim();
  msg.className = "ok";
  msg.textContent = `Спасибо${name ? ", " + name : ""}! ${fmt(amount)} добавлены к проекту «${p.name}».`;
};

// ---------- волонтёры ----------
$("volForm").onsubmit = e => {
  e.preventDefault();
  const name = $("vname").value.trim(), phone = $("vphone").value.trim();
  const ok = /^\+?[\d\s()-]{9,16}$/.test(phone);
  $("vname").classList.toggle("bad", !name);
  $("vphone").classList.toggle("bad", !ok);
  const msg = $("vmsg");
  if (!name || !ok) { msg.className = "badmsg"; msg.textContent = !name ? "Введите имя." : "Введите телефон, например +996 700 123 456."; return; }
  try {
    const all = JSON.parse(localStorage.getItem("volunteers") || "[]");
    all.push({name, phone, role:$("vrole").value, date:new Date().toISOString()});
    localStorage.setItem("volunteers", JSON.stringify(all));
  } catch (_) {}
  msg.className = "ok";
  msg.textContent = `Спасибо, ${name}! Координатор позвонит вам по номеру ${phone}.`;
  e.target.reset();
};

load(); renderTotal(); renderCards(); setAmount(500);