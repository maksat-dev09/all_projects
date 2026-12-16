// Данные приходят с сервера (window.PROJECTS), пожертвования и волонтёры уходят в базу через /api/...
let PROJECTS = window.PROJECTS;
const AMOUNTS = [300, 500, 1000, 2000];
const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString("ru-RU") + " сом";
const plural = (n, f) => f[n % 10 === 1 && n % 100 !== 11 ? 0 : [2,3,4].includes(n % 10) && ![12,13,14].includes(n % 100) ? 1 : 2];
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

async function post(url, body){
  const r = await fetch(url, {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)});
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "Ошибка сервера. Попробуйте ещё раз.");
  return data;
}

function renderTotal(){
  if (!$("total")) return;
  const sum = PROJECTS.reduce((s, p) => s + p.raised, 0);
  const goal = PROJECTS.reduce((s, p) => s + p.goal, 0);
  $("total").textContent = fmt(sum);
  $("totalBar").style.width = Math.min(100, sum / goal * 100) + "%";
  $("totalNote").textContent = `Цель года: ${fmt(goal)}`;
}

function renderCards(){
  if (!$("cards")) return;
  $("cards").innerHTML = PROJECTS.map(p => {
    const pct = Math.min(100, Math.round(p.raised / p.goal * 100));
    return `<article class="card">
      <div class="tag" aria-hidden="true">${esc(p.icon)}</div>
      <h3>${esc(p.name)}</h3><p>${esc(p.text)}</p>
      <div class="bar"><i style="width:${pct}%"></i></div>
      <div class="nums"><span>${fmt(p.raised)}</span><span>${pct}% из ${fmt(p.goal)}</span></div>
      <button data-id="${esc(p.id)}">Поддержать проект</button>
    </article>`;
  }).join("");
}

function initDonate(){
  // ---------- форма пожертвования ----------
  let amount = 500;
  $("project").innerHTML = PROJECTS.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");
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


  $("donateForm").onsubmit = async e => {
    e.preventDefault();
    const msg = $("dmsg");
    if (amount < 50) { msg.className = "badmsg"; msg.textContent = "Введите сумму от 50 сом."; return; }
    try {
      const res = await post("/api/donate", {project:$("project").value, amount, name:$("dname").value.trim(), monthly:$("monthly").checked});
      PROJECTS = res.projects; renderTotal(); renderCards();
      const p = PROJECTS.find(x => x.id === $("project").value), name = $("dname").value.trim();
      msg.className = "ok";
      msg.textContent = `Спасибо${name ? ", " + name : ""}! ${fmt(amount)} добавлены к проекту «${p.name}».`;
    } catch (err) { msg.className = "badmsg"; msg.textContent = err.message; }
  };

  const want = new URLSearchParams(location.search).get("project");
  if (PROJECTS.some(p => p.id === want)) $("project").value = want;
  setAmount(500);
}

function initVolunteer(){
  // ---------- волонтёры ----------
  $("volForm").onsubmit = async e => {
    e.preventDefault();
    const name = $("vname").value.trim(), phone = $("vphone").value.trim(), msg = $("vmsg");
    $("vname").classList.toggle("bad", !name);
    try {
      await post("/api/volunteer", {name, phone, role:$("vrole").value});
      $("vphone").classList.remove("bad");
      msg.className = "ok";
      msg.textContent = `Спасибо, ${name}! Координатор позвонит вам по номеру ${phone}.`;
      e.target.reset();
    } catch (err) { $("vphone").classList.toggle("bad", !!name); msg.className = "badmsg"; msg.textContent = err.message; }
  };

}

$("cards") && ($("cards").onclick = e => {
  const b = e.target.closest("button"); if (!b) return;
  location.href = "/donate?project=" + encodeURIComponent(b.dataset.id);
});

renderTotal(); renderCards();
if ($("donateForm")) initDonate();
if ($("volForm")) initVolunteer();
