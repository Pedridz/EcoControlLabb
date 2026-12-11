const KEY = "ecocontrol_v1";
const INC = ["Equipo encendido sin uso", "Luces encendidas", "Falla de equipo", "Otra"];
const D0 = { p: 150, t: 3, f: "", h: "20:00" };

let S = { cfg: { ...D0 }, rec: [], del: [] };
let localOk = true;

try {
  const x = JSON.parse(localStorage.getItem(KEY) || "null");
  if (x && Array.isArray(x.rec)) {
    S = { cfg: Object.assign({}, D0, x.cfg), rec: x.rec, del: x.del || [] };
  }
} catch (e) {}

try {
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist();
  }
} catch (e) {}

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));

function toast(m) {
  const t = $("toast");
  t.textContent = m;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2400);
}

const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
    localOk = true;
  } catch (e) {
    localOk = false;
  }
  estado();
};

function estado() {
  $("est").textContent = !localOk
    ? "⚠️ Este navegador no permite guardar. Exporta tu copia para no perder datos."
    : "✔ Guardado localmente en este dispositivo";
}

const pad = (n) => String(n).padStart(2, "0");
const fstr = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const hoy = () => fstr(new Date());
const dia = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return fstr(d);
};

const mins = (s) => {
  const [a, b] = s.split(":").map(Number);
  return a * 60 + b;
};

function horas(i, f) {
  if (!i || !f) return 0;
  let d = mins(f) - mins(i);
  if (d < 0) d += 1440;
  return d / 60;
}

const kwh = (r) => (r.usados * S.cfg.p * r.horas) / 1000;
const fmt = (n, d = 1) =>
  Number(n).toLocaleString("es-MX", {
    maximumFractionDigits: d,
    minimumFractionDigits: d,
  });

const reales = () => S.rec.filter((r) => !r.demo);

let inc = new Set();
let luces = "No";

$("inc").innerHTML = INC.map(
  (x) => `<button type="button" class="chip" data-v="${x}">${x}</button>`
).join("");

$("inc").onclick = (e) => {
  const b = e.target.closest(".chip");
  if (!b) return;
  b.classList.toggle("on");
  inc.has(b.dataset.v) ? inc.delete(b.dataset.v) : inc.add(b.dataset.v);
};

$("luces").onclick = (e) => {
  const b = e.target.closest(".chip");
  if (!b) return;
  luces = b.dataset.v;
  [...$("luces").children].forEach((c) => c.classList.toggle("on", c === b));
};

function calcH() {
  $("horas").textContent = "Tiempo de uso: " + fmt(horas($("ini").value, $("fin").value)) + " h";
}

["ini", "fin"].forEach((i) => ($(i).oninput = calcH));
$("fecha").value = hoy();
calcH();

function avisoHoy() {
  const hay = reales().some((r) => r.fecha === hoy());
  $("alertas").innerHTML =
    !hay && !S.rec.some((r) => r.demo)
      ? `<div class="warn">Aún no hay registro de hoy. Captura la sesión antes de cerrar el laboratorio.</div>`
      : "";
}

$("guardar").onclick = () => {
  const r = {
    id: Date.now(),
    fecha: $("fecha").value,
    turno: $("turno").value,
    ini: $("ini").value,
    fin: $("fin").value,
    usados: Math.max(0, parseInt($("usados").value) || 0),
    cierre: Math.max(0, parseInt($("cierre").value) || 0),
    luces,
    inc: [...inc],
    obs: $("obs").value.trim(),
  };

  if (!r.fecha || !r.ini || !r.fin) {
    toast("Completa fecha y horarios");
    return;
  }

  r.horas = horas(r.ini, r.fin);

  if (r.cierre > r.usados) {
    toast("Los equipos encendidos al cierre no pueden superar los usados");
    return;
  }

  S.rec.push(r);
  save();

  const rec = [];
  if (r.cierre > 0)
    rec.push(`Hay ${r.cierre} equipo(s) encendido(s) al cierre: apágalos o suspéndelos.`);
  if (luces === "Sí") rec.push("Apaga las luces antes de salir.");
  if (S.cfg.h && r.fin > S.cfg.h)
    rec.push(
      "El cierre fue posterior a la hora oficial (" +
        S.cfg.h +
        "): revisa si hubo actividad."
    );

  $("alertas").innerHTML = rec.length
    ? `<div class="warn"><b>Recomendaciones</b><ul>${rec
        .map((x) => `<li>${esc(x)}</li>`)
        .join("")}</ul></div>`
    : `<div class="warn" style="background:var(--pri2);color:var(--pri)">Registro guardado. ¡Buen cierre!</div>`;

  toast("Registro guardado");

  inc.clear();
  [...$("inc").children].forEach((c) => c.classList.remove("on"));
  $("obs").value = "";
  $("cierre").value = 0;
  luces = "No";
  [...$("luces").children].forEach((c) => c.classList.toggle("on", c.dataset.v === "No"));

  lista();
  resumen();
  window.scrollTo({ top: 0, behavior: "smooth" });
};

function banner() {
  const d = S.rec.some((x) => x.demo);
  $("ban").innerHTML = d
    ? `<div class="warn">Estás viendo <b>datos de ejemplo</b>. Puedes quitarlos en Ajustes.</div>`
    : "";
}

function lista() {
  banner();
  const rs = [...S.rec].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);
  $("lista").innerHTML = rs.length
    ? rs
        .map(
          (r) => `<div class="item">
            <h3>${esc(r.fecha)} · ${esc(r.turno)}${r.demo ? " · <small>(ejemplo)</small>" : ""}</h3>
            <p>${esc(r.ini)}–${esc(r.fin)} (${fmt(r.horas)} h) · ${r.usados} equipos · ${fmt(kwh(r))} kWh est.</p>
            <p>Al cierre: ${r.cierre} equipo(s), luces: ${esc(r.luces)}${
            r.inc && r.inc.length ? " · " + esc(r.inc.join(", ")) : ""
          }</p>
            ${r.obs ? `<p>“${esc(r.obs)}”</p>` : ""}
            <button data-d="${r.id}">Eliminar</button>
          </div>`
        )
        .join("")
    : `<p class="hint">Todavía no hay registros.</p><button class="btn sec" id="verEj">Ver con datos de ejemplo</button>`;
}

$("lista").onclick = (e) => {
  if (e.target.id === "verEj") {
    cargarDemo();
    return;
  }
  const d = e.target.dataset.d;
  if (!d) return;

  if (e.target.dataset.s) {
    const r = S.rec.find((x) => x.id == d);
    S.rec = S.rec.filter((x) => x.id != d);
    if (r && !r.demo) {
      S.del.push(r.id);
    }
    save();
    refrescar();
    toast("Eliminado");
    return;
  }
  e.target.dataset.s = 1;
  e.target.textContent = "Toca otra vez para confirmar";
};

function resumen() {
  const dias = [...Array(7)].map((_, i) => dia(6 - i));
  const prev = [...Array(7)].map((_, i) => dia(13 - i));
  const por = (d) => S.rec.filter((r) => r.fecha === d).reduce((a, r) => a + kwh(r), 0);

  const v = dias.map(por);
  const a = v.reduce((x, y) => x + y, 0);
  const b = prev.map(por).reduce((x, y) => x + y, 0);

  const tot = S.rec.reduce((x, r) => x + kwh(r), 0);
  const hs = S.rec.reduce((x, r) => x + r.horas, 0);
  const olv = S.rec.filter((r) => r.cierre > 0 || r.luces === "Sí").length;
  const pct = S.rec.length ? (olv / S.rec.length) * 100 : 0;
  const max = Math.max(...v, 0.001);
  const f = parseFloat(S.cfg.f);

  const cmp =
    b > 0
      ? `${a >= b ? "+" : ""}${fmt(((a - b) / b) * 100, 0)} % frente a la semana anterior`
      : "Sin semana anterior para comparar";

  $("v-res").innerHTML =
    (S.rec.some((x) => x.demo)
      ? `<div class="warn">Estás viendo <b>datos de ejemplo</b>.</div>`
      : "") +
    `<div class="card">
      <div class="kpis">
        <div class="kpi"><b>${fmt(tot)}</b><span>kWh estimados (total)</span></div>
        <div class="kpi"><b>$${fmt(tot * S.cfg.t, 0)}</b><span>Costo estimado (MXN)</span></div>
        <div class="kpi"><b>${fmt(hs)}</b><span>Horas de uso registradas</span></div>
        <div class="kpi"><b>${fmt(pct, 0)} %</b><span>Cierres con equipos o luces encendidos</span></div>
        ${f > 0 ? `<div class="kpi"><b>${fmt(tot * f)}</b><span>kg CO₂e estimados</span></div>` : ""}
        <div class="kpi"><b>${S.rec.length}</b><span>Registros</span></div>
      </div>
    </div>
    <div class="card">
      <b>Últimos 7 días (kWh)</b>
      <p class="hint">Esta semana: ${fmt(a)} kWh · ${cmp}</p>
      <div class="bars">${v
        .map(
          (x, i) =>
            `<div class="bar">${x > 0 ? fmt(x, 1) : ""}<i style="height:${(x / max) * 80}%"></i>${dias[
              i
            ].slice(8)}</div>`
        )
        .join("")}</div>
    </div>
    <p class="hint">Valores estimados: equipos usados × potencia promedio × horas de uso.</p>`;
}

function ajustes() {
  $("p").value = S.cfg.p;
  $("t").value = S.cfg.t;
  $("f").value = S.cfg.f;
  $("h").value = S.cfg.h;
}

$("gAju").onclick = () => {
  S.cfg = {
    p: parseFloat($("p").value) || 0,
    t: parseFloat($("t").value) || 0,
    f: $("f").value,
    h: $("h").value,
  };
  save();
  refrescar();
  toast("Parámetros guardados");
};

function cargarDemo() {
  if (S.rec.some((x) => x.demo)) {
    toast("Los ejemplos ya están cargados");
    return;
  }
  for (let n = 6; n >= 0; n--) {
    for (const [tu, a, b, u, c] of [
      ["Matutino", "08:00", "14:00", 18 + (n % 3), n % 3 === 0 ? 2 : 0],
      ["Vespertino", "14:00", "20:00", 16 + (n % 4), n % 2 ? 1 : 0],
    ]) {
      S.rec.push({
        id: -(n * 10 + (tu === "Matutino" ? 1 : 2)),
        demo: true,
        fecha: dia(n),
        turno: tu,
        ini: a,
        fin: b,
        usados: u,
        cierre: c,
        luces: c > 1 ? "Sí" : "No",
        inc: c ? ["Equipo encendido sin uso"] : [],
        obs: "",
        horas: 6,
      });
    }
  }
  save();
  refrescar();
  toast("Datos de ejemplo cargados");
}

$("demo").onclick = cargarDemo;
$("nodemo").onclick = () => {
  S.rec = S.rec.filter((x) => !x.demo);
  save();
  refrescar();
  toast("Ejemplos quitados");
};

// Descarga nativa en navegador estándar (CSV / JSON)
function descargarArchivo(nombre, texto, mimeType) {
  try {
    const blob = new Blob([texto], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Archivo descargado: " + nombre);
  } catch (e) {
    $("out").hidden = false;
    $("out").value = texto;
    $("out").select();
    toast("Copia este texto y guárdalo en un archivo");
  }
}

$("exp").onclick = () => {
  const q = (x) => '"' + String(x).replace(/"/g, '""') + '"';
  const head =
    "fecha,turno,inicio,fin,horas,equipos_usados,equipos_encendidos_cierre,luces_cierre,incidencias,observaciones,kwh_estimado";
  // Añadimos BOM UTF-8 (﻿) para que Excel abra acentos correctamente
  const csvContent =
    "﻿" +
    [
      head,
      ...reales().map((r) =>
        [
          r.fecha,
          r.turno,
          r.ini,
          r.fin,
          r.horas.toFixed(2),
          r.usados,
          r.cierre,
          r.luces,
          q((r.inc || []).join("; ")),
          q(r.obs || ""),
          kwh(r).toFixed(3),
        ].join(",")
      ),
    ].join("
");

  descargarArchivo("ecocontrol_registros.csv", csvContent, "text/csv;charset=utf-8;");
};

$("expj").onclick = () => {
  const jsonContent = JSON.stringify({ v: 1, cfg: S.cfg, rec: reales() }, null, 2);
  descargarArchivo("ecocontrol_copia.json", jsonContent, "application/json");
};

$("imp").onchange = (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const x = JSON.parse(rd.result);
      if (!Array.isArray(x.rec)) throw 0;
      const ids = new Set(S.rec.map((r) => r.id));
      let n = 0;
      x.rec.forEach((r) => {
        if (r && r.id && r.fecha && !ids.has(r.id)) {
          delete r.demo;
          S.rec.push(r);
          n++;
        }
      });
      if (x.cfg) S.cfg = Object.assign({}, S.cfg, x.cfg);
      save();
      refrescar();
      toast(n + " registros restaurados");
    } catch (_) {
      toast("El archivo no es una copia válida");
    }
  };
  rd.readAsText(f);
};

$("borrar").onclick = () => {
  const c = $("conf");
  if (c.hidden) {
    c.hidden = false;
    c.textContent =
      "Toca de nuevo “Borrar todos los registros” para confirmar. Exporta antes tu copia.";
    return;
  }
  reales().forEach((x) => {
    S.del.push(x.id);
  });
  S.rec = S.rec.filter((x) => x.demo);
  save();
  c.hidden = true;
  refrescar();
  toast("Registros borrados");
};

$("nav").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  [...$("nav").children].forEach((x) => x.classList.toggle("on", x === b));
  ["reg", "his", "res", "aju"].forEach((t) => ($("v-" + t).hidden = t !== b.dataset.t));
  window.scrollTo(0, 0);
};

function refrescar() {
  ajustes();
  lista();
  resumen();
  avisoHoy();
  estado();
}

refrescar();
save();
