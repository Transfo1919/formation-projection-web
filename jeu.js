"use strict";
/* Simulateur de formation à la projection (logique de VideoPsalm 1.27).
   Règle centrale, comme dans VideoPsalm : la diapositive sélectionnée part à l'écran,
   sauf si le Bouclier est mis. Écran noir, Texte masqué et Figer agissent sur la sortie. */

const D = window.DONNEES;
const $ = (s) => document.querySelector(s);
const APP = location.protocol.startsWith("http") || new URLSearchParams(location.search).has("app");  // logiciel : page servie en local
const norm = (t) => t.toLowerCase().replace(/œ/g, "oe").normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const echap = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* ================= Dates ================= */
function dimanche(decalage = 0) {
  const d = new Date();
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7) + decalage * 7);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

/* ================= Éléments d'agenda ================= */
const NOM_PARTIE = { R: "Refrain", S: "Strophe ", P: "Partie " };

function sequence(parties) {
  // VideoPsalm répète le refrain après chaque strophe quand il n'est écrit qu'une fois
  const refrains = parties.filter((p) => p[0] === "R");
  if (refrains.length !== 1) return parties;
  const out = [];
  for (const p of parties) {
    if (p[0] === "R") continue;
    out.push(p);
    if (p[0].startsWith("S")) out.push(refrains[0]);
  }
  return out;
}

const NUM_DOUBLES = new Set(D.chants.map((c) => c.n).filter((n, i, t) => t.indexOf(n) !== i));
const chant = (n) => chantK(D.chants.findIndex((c) => c.n === n));
function chantK(k) {
  const c = D.chants[k], n = c.n;
  return {
    id: "c" + n + (NUM_DOUBLES.has(n) ? "-" + k : ""), type: "chant", n, titre: c.t, nom: `CE ${n} ${c.t}`, parties: c.s,
    diapos: sequence(c.s).map(([lab, texte]) => ({ lab, texte })),
  };
}

const LIVRES = D.bible.livres.map((l) => l[0]);
const LIVRES_N = LIVRES.map((l) => norm(l).replace(/ /g, ""));
const ALIAS = { jn: "Jean", mt: "Matthieu", mc: "Marc", lc: "Luc", ac: "Actes", rm: "Romains", ap: "Apocalypse",
  gn: "Genèse", ex: "Exode", ps: "Psaumes", pr: "Proverbes", es: "Ésaïe", is: "Ésaïe", jr: "Jérémie", ez: "Ézékiel",
  ph: "Philippiens", hb: "Hébreux", jc: "Jacques", ga: "Galates", ep: "Éphésiens", col: "Colossiens", dt: "Deutéronome" };

function trouverLivre(t) {
  const n = norm(t).replace(/ /g, "");
  if (!n) return -1;
  if (ALIAS[n]) return LIVRES.indexOf(ALIAS[n]);
  let i = LIVRES_N.indexOf(n);
  if (i >= 0) return i;
  return LIVRES_N.findIndex((l) => l.startsWith(n));
}

function lireReference(q) {
  const m = q.trim().match(/^([1-3]?\s*[^\d\s][^\d]*?)\s*(\d+)(?:\s*[:.,\s]\s*(\d+)(?:\s*-\s*(\d+))?)?\s*$/i);
  if (!m) return null;
  const li = trouverLivre(m[1]);
  if (li < 0) return null;
  const chapitres = D.bible.livres[li][1];
  const ch = +m[2];
  if (ch < 1 || ch > chapitres.length) return null;
  const nv = chapitres[ch - 1].length;
  let v1 = m[3] ? +m[3] : 1, v2 = m[4] ? +m[4] : (m[3] ? v1 : nv);
  v1 = Math.max(1, Math.min(v1, nv)); v2 = Math.max(v1, Math.min(v2, nv));
  return { li, ch, v1, v2 };
}

function passage(li, ch, v1, v2) {
  const livre = LIVRES[li];
  const versets = D.bible.livres[li][1][ch - 1];
  const ref = `${livre} ${ch}:${v1 === v2 ? v1 : v1 + "-" + v2}`;
  const diapos = [];
  for (let v = v1; v <= v2; v++) diapos.push({ lab: String(v), n: v, texte: versets[v - 1], ref: `${livre} ${ch}:${v}` });
  return { id: `b:${livre}:${ch}:${v1}-${v2}`, type: "bible", livre, ch, v1, v2, ref, titre: ref, nom: `LSG ${ref}`, diapos };
}
function bible(livre, ch, v1, v2) {
  const li = LIVRES.indexOf(livre);
  const nv = D.bible.livres[li][1][ch - 1].length;
  return passage(li, ch, v1 ?? 1, v2 ?? (v1 ?? nv));
}

const FICHIERS = {
  bienvenue: { id: "img-bienvenue", type: "image", nom: "Bienvenue.jpg", art: "bienvenue", h1: "Bienvenue", p: "Église Bethesda · Le culte va bientôt commencer" },
  repas: { id: "img-repas", type: "image", nom: "Repas fraternel.jpg", art: "repas", h1: "Repas fraternel", p: "Dimanche après le culte · Salle du bas · Tout le monde est invité" },
  noel: { id: "img-noel", type: "image", nom: "Veillée de Noël.jpg", art: "noel", h1: "Veillée de Noël", p: "24 décembre à 19 h · Venez en famille" },
  camp: { id: "vid-camp", type: "video", nom: "Camp de jeunes.mp4", art: "camp", h1: "Camp de jeunes", p: "Inscriptions ouvertes · Parlez-en aux responsables", duree: 12 },
};
const fichier = (k) => ({ ...FICHIERS[k], titre: FICHIERS[k].nom, diapos: [{ lab: "", texte: FICHIERS[k].nom }] });

/* ================= État du logiciel ================= */
let S;
function etatInitial() {
  return {
    projette: false, noir: false, texteCache: false, bouclier: false, fige: false, figeO: null,
    agenda: [], nomAgenda: "Agenda sans nom", enregistre: false, agendasRecents: [],
    selAgenda: -1, charge: null, selDiapo: -1, sortie: null,
    onglet: "recueils", resultats: [], selRes: -1, video: { lecture: false, t: 0 },
  };
}

function sortieSalle() {
  if (!S.projette) return { t: "bureau" };
  if (S.fige && S.figeO) return S.figeO;
  if (S.noir) return { t: "noir" };
  if (!S.sortie) return { t: "fond" };
  const { item, i } = S.sortie;
  if (item.type === "image" || item.type === "video") return { t: "media", item, i: 0 };
  return { t: S.texteCache ? "fond" : "texte", item, i };
}
const cle = (o) => o.t + (o.item ? `:${o.item.id}:${o.i}` : "");

function decrire(o) {
  if (o.t === "bureau") return "le bureau de Windows";
  if (o.t === "noir") return "un écran noir";
  if (o.t === "fond") return "le fond sans texte";
  if (o.t === "media") return `« ${o.item.nom} »`;
  const d = o.item.diapos[o.i];
  return o.item.type === "bible" ? d.ref : `${o.item.titre} (${nomPartie(d.lab)})`;
}
const nomPartie = (lab) => (lab === "R" ? "refrain" : lab.startsWith("S") ? "strophe " + lab.slice(1) : lab);

/* ================= Actions (comme dans VideoPsalm) ================= */
const A = {
  projeter() { S.projette = !S.projette; },
  noir() { S.noir = !S.noir; },
  texte() { S.texteCache = !S.texteCache; },
  bouclier() {
    S.bouclier = !S.bouclier;
    if (!S.bouclier && S.charge && S.selDiapo >= 0) S.sortie = { item: S.charge, i: S.selDiapo };
  },
  figer() {
    if (S.fige) { S.fige = false; S.figeO = null; } else { S.figeO = sortieSalle(); S.fige = true; }
  },
  charger(item) { S.charge = item; S.selDiapo = -1; },
  diapo(i) {
    if (!S.charge || i < 0 || i >= S.charge.diapos.length) return;
    S.selDiapo = i;
    if (!S.bouclier) {
      if (S.charge.type === "video" && S.sortie?.item !== S.charge) S.video = { lecture: false, t: 0 };
      S.sortie = { item: S.charge, i };
    }
  },
  suivant() { if (S.charge) A.diapo(Math.min(S.selDiapo + 1, S.charge.diapos.length - 1)); },
  clicAgenda(i) { S.selAgenda = i; S.selRes = -1; A.charger(S.agenda[i]); },
  doubleAgenda(i) { A.clicAgenda(i); S.bouclier = false; A.diapo(0); },
  clicResultat(k) {
    S.selRes = k; S.selAgenda = -1;
    A.charger(elementResultat(S.resultats[k]));
    A.diapo(0);
  },
  ajouter() {
    if (S.selRes < 0 || !S.resultats[S.selRes]) { toast("info", "Rien à ajouter", "Cliquez d'abord sur un chant ou un passage dans la liste."); return; }
    const item = elementResultat(S.resultats[S.selRes]);
    S.agenda.push(item); S.enregistre = false;
    S.selAgenda = S.agenda.length - 1; S.selRes = -1; A.charger(item);
  },
  supprimer() {
    if (S.selAgenda < 0) { toast("info", "Rien de sélectionné", "Cliquez d'abord sur l'élément de l'agenda à retirer."); return; }
    const [retire] = S.agenda.splice(S.selAgenda, 1);
    if (S.charge === retire) { S.charge = null; S.selDiapo = -1; }
    S.selAgenda = -1; S.enregistre = false;
  },
  lecture() {
    const it = S.sortie?.item;
    if (!it || it.type !== "video") { toast("info", "Pas de vidéo", "F5 lance la vidéo affichée à l'écran. Cliquez d'abord sur la vidéo dans l'agenda."); return; }
    if (S.video.t >= it.duree) S.video.t = 0;
    S.video.lecture = !S.video.lecture;
  },
};

function agir(nom, ...args) { A[nom](...args); maj(); }

/* ================= Recherche (Recueils / Bibles) ================= */
let normVersets = null;
function chercher() {
  const q = $("#recherche").value;
  const n = norm(q);
  const r = [];
  if (S.onglet === "recueils") {
    if (/^\d+$/.test(n)) {
      D.chants.forEach((c, k) => { if (String(c.n) === n) r.push({ type: "chant", k }); });
      D.chants.forEach((c, k) => { if (String(c.n) !== n && String(c.n).startsWith(n)) r.push({ type: "chant", k }); });
    } else {
      const mots = n.split(" ").filter(Boolean);
      const titre = [], texte = [];
      D.chants.forEach((c, k) => {
        const t = norm(c.t), p = norm(c.s.map((s) => s[1]).join(" "));
        if (mots.every((m) => t.includes(m))) titre.push({ type: "chant", k });
        else if (mots.every((m) => p.includes(m) || t.includes(m))) texte.push({ type: "chant", k });
      });
      r.push(...titre, ...texte);
    }
  } else if (n) {
    const ref = lireReference(q);
    if (ref) r.push({ type: "bible", ...ref });
    else if (n.length >= 4) {
      if (!normVersets) {
        normVersets = [];
        D.bible.livres.forEach(([, chs], li) => chs.forEach((vs, c) => vs.forEach((t, v) => normVersets.push([li, c + 1, v + 1, norm(t)]))));
      }
      const mots = n.split(" ");
      for (const [li, ch, v, t] of normVersets) {
        if (mots.every((m) => t.includes(m))) { r.push({ type: "bible", li, ch, v1: v, v2: v }); if (r.length >= 40) break; }
      }
    }
  }
  S.resultats = r.slice(0, 120);
  S.selRes = -1;
  majResultats();
}

function elementResultat(r) {
  return r.type === "chant" ? chantK(r.k) : passage(r.li, r.ch, r.v1, r.v2);
}

/* ================= Affichage ================= */
const CROIX = `<svg class="croix" viewBox="0 0 160 46" preserveAspectRatio="xMidYMax slice"><path d="M0 46 C30 30 55 24 80 23 C105 24 130 30 160 46Z" fill="#070b18"/><g fill="#070b18"><rect x="78.4" y="4" width="3.2" height="22"/><rect x="72.5" y="9" width="15" height="2.8"/><rect x="58" y="12" width="2.2" height="15"/><rect x="54" y="15.5" width="10.2" height="2"/><rect x="99.8" y="12" width="2.2" height="15"/><rect x="95.8" y="15.5" width="10.2" height="2"/></g></svg>`;

function dessinerEcran(el, o) {
  if (o.t === "bureau") {
    el.innerHTML = `<div class="bureau"><div class="icones"><div><span></span>Corbeille</div><div><span></span>VideoPsalm</div><div><span></span>Documents</div></div>
      <div class="info">Bureau de Windows : VideoPsalm ne projette pas</div><div class="barre"><i></i><i></i><i></i><i></i></div></div>`;
    return;
  }
  if (o.t === "noir") { el.innerHTML = ""; return; }
  if (o.t === "media") {
    const it = o.item, video = it.type === "video";
    const etat = video ? (S.video.lecture ? "" : `<div class="pause">${S.video.t > 0 ? "⏸ En pause" : "▶ Vidéo prête (F5 pour lancer)"}</div>`) : "";
    el.innerHTML = `<div class="art art-${it.art}${video && S.video.lecture ? " joue" : ""}"><h1>${echap(it.h1)}</h1><div class="trait"></div><p>${echap(it.p)}</p>${etat}</div>`;
    return;
  }
  let h = `<div class="fond-eglise">${CROIX}</div>`;
  if (o.t === "texte") {
    const d = o.item.diapos[o.i];
    const lignes = d.texte.split("\n");
    const long = Math.max(...lignes.map((l) => l.length));
    let fs = o.item.type === "bible"
      ? (d.texte.length < 110 ? 4.8 : d.texte.length < 220 ? 4 : 3.3)
      : Math.min(5.2, 34 / Math.max(lignes.length + 1.5, 5.5), 150 / Math.max(long, 20));
    h += `<div class="texte-proj" style="font-size:${fs.toFixed(2)}cqw">${echap(d.texte)}</div>`;
    if (o.item.type === "bible") h += `<div class="ref-haut">${echap(d.ref)}</div><div class="ref-bas">Bible Segond 1910</div>`;
  }
  el.innerHTML = h;
}

function icone(item) { return { chant: "ic-chant", bible: "ic-bible", image: "ic-image", video: "ic-video" }[item.type]; }

function majResultats() {
  const ul = $("#resultats");
  if (S.onglet === "recueils") {
    const q = $("#recherche").value.trim();
    ul.innerHTML = `<li class="groupe-r">${echap(D.recueil)} (${q ? S.resultats.length + " résultat" + (S.resultats.length > 1 ? "s" : "") : D.chants.length + " chants"})</li>` +
      (q ? S.resultats : D.chants.map((c, k) => ({ type: "chant", k }))).slice(0, 400).map((r, k) => {
        const c = D.chants[r.k];
        return `<li class="res${k === S.selRes ? " sel" : ""}" data-k="${k}"><span class="ic ic-chant"></span><b>${c.n}</b>${echap(c.t)}</li>`;
      }).join("") + (q && !S.resultats.length ? `<li class="note">Aucun chant trouvé. Essayez avec moins de mots ou le numéro.</li>` : "");
    if (!q) S.resultats = D.chants.map((c, k) => ({ type: "chant", k }));
  } else {
    const q = $("#recherche").value.trim();
    if (!q) { ul.innerHTML = `<li class="note">Tapez une référence, par exemple <b>Jean 3:16-17</b> ou <b>Ps 23</b>. On peut aussi taper des mots du verset.</li>`; return; }
    ul.innerHTML = `<li class="groupe-r">Bible Segond 1910</li>` + S.resultats.map((r, k) => {
      const it = passage(r.li, r.ch, r.v1, r.v2);
      const extrait = it.diapos[0].texte.slice(0, 60);
      return `<li class="res${k === S.selRes ? " sel" : ""}" data-k="${k}" title="${echap(it.diapos[0].texte)}"><span class="ic ic-bible"></span><b style="min-width:auto">${echap(it.ref)}</b><span style="color:#777">${echap(extrait)}…</span></li>`;
    }).join("") + (!S.resultats.length ? `<li class="note">Référence non reconnue. Écrivez le livre puis le chapitre et les versets : <b>Romains 8:28</b>.</li>` : "");
  }
}

function majParoles() {
  const it = S.charge;
  $("#icParoles").className = "ic " + (it ? icone(it) : "");
  $("#titreParoles").textContent = it ? it.nom : "Aucun élément";
  $("#pNumero").textContent = it?.type === "chant" ? it.n : "";
  $("#pTitre").textContent = it ? it.titre : "";
  const p = $("#paroles");
  if (!it) { p.innerHTML = `<p style="color:#999">Cliquez sur un élément de l'agenda, ou sur un chant ou un passage trouvé dans Recueils ou Bibles.</p>`; return; }
  const actuel = S.selDiapo >= 0 ? it.diapos[S.selDiapo] : null;
  if (it.type === "chant") {
    p.innerHTML = it.parties.map(([lab, txt]) =>
      `<div class="bloc${actuel && actuel.texte === txt ? " actuel" : ""}"><span class="lab">${NOM_PARTIE[lab[0]] ? NOM_PARTIE[lab[0]] + (lab[0] === "R" ? "" : lab.slice(1)) : lab}</span><div class="txt">${echap(txt)}</div></div>`).join("");
  } else if (it.type === "bible") {
    p.innerHTML = `<div class="bloc"><span class="lab">${echap(it.ref)}</span><div class="txt">${it.diapos.map((d) => `<span${actuel === d ? ' style="background:#fde2e2"' : ""}><span class="vn">${d.n}</span>${echap(d.texte)}</span>`).join(" ")}</div></div>`;
  } else {
    p.innerHTML = `<p>${it.type === "video" ? "Vidéo" : "Image"} : <b>${echap(it.nom)}</b></p><p style="color:#777">${it.type === "video" ? "Cliquez sur la diapositive pour l'afficher, puis F5 (ou ▶) pour lancer et mettre en pause." : "Cliquez sur la diapositive pour l'afficher."}</p>`;
  }
}

function majDiapos() {
  const it = S.charge;
  $("#icDiapos").className = "ic " + (it ? icone(it) : "");
  $("#titreDiapos").textContent = it ? it.nom : "";
  const direct = S.sortie;
  $("#diapos").innerHTML = it ? it.diapos.map((d, i) =>
    `<li data-i="${i}" class="${i === S.selDiapo ? "sel" : ""}${direct && direct.item === it && direct.i === i ? " direct" : ""}"><span class="cc">✓</span><span class="dl">${echap(d.lab)}</span><span class="dt">${echap(d.texte)}</span></li>`).join("") : "";
}

function maj() {
  $("#nomAgenda").textContent = S.nomAgenda;
  $("#titreAgenda").textContent = (S.enregistre ? "" : "*") + S.nomAgenda;
  $("#agenda").innerHTML = S.agenda.map((it, i) =>
    `<li data-i="${i}" class="${i === S.selAgenda ? "sel" : ""}"><span class="ic ${icone(it)}"></span><span class="nom">${echap(it.nom)}</span></li>`).join("");
  $("#agendaVide").hidden = S.agenda.length > 0;
  $("#tRecueils").classList.toggle("actif", S.onglet === "recueils");
  $("#tBibles").classList.toggle("actif", S.onglet === "bibles");
  $("#versionBible").hidden = S.onglet !== "bibles";
  majResultats(); majParoles(); majDiapos();
  for (const [id, on] of [["#bProjeter", S.projette], ["#bNoir", S.noir], ["#bTexte", S.texteCache], ["#bBouclier", S.bouclier], ["#bFiger", S.fige]])
    $(id).classList.toggle("on", on);
  const vid = S.sortie?.item?.type === "video" ? S.sortie.item : null;
  $("#bLecture").textContent = S.video.lecture ? "⏸" : "▶";
  $("#mTemps").textContent = vid ? `0:${String(Math.floor(S.video.t)).padStart(2, "0")}` : "0:00";
  $("#mProgres").style.width = vid ? `${(100 * S.video.t) / vid.duree}%` : "0";
  dessinerEcran($("#apercu"), sortieSalle());
  appliquerHalo();
  verifier();
}

/* ================= Messages ================= */
function toast(genre, titre, texte, duree = 5200) {
  const t = document.createElement("div");
  t.className = "toast " + genre;
  t.innerHTML = `<b>${titre}</b>${texte || ""}`;
  $("#toasts").prepend(t);
  setTimeout(() => t.remove(), MOBILE.matches ? Math.min(duree, 3500) : duree);
  while ($("#toasts").children.length > (MOBILE.matches ? 1 : 2)) $("#toasts").lastChild.remove();
}

/* ================= Menus et dialogues ================= */
function fermerFenetres() { $("#menuDeroulant").hidden = true; $("#dialogue").hidden = true; $("#voile").hidden = true; }

function menu(bouton, entrees) {
  const m = $("#menuDeroulant");
  m.innerHTML = entrees.map((e, k) => e.titre ? `<div class="titre">${e.titre}</div>` : `<div data-k="${k}" class="${e.off ? "off" : ""}">${e.texte}</div>`).join("");
  const r = bouton.getBoundingClientRect();
  m.hidden = false;
  m.style.left = Math.max(8, Math.min(r.right + 4, innerWidth - m.offsetWidth - 8)) + "px";
  m.style.top = Math.min(r.top, innerHeight - m.offsetHeight - 8) + "px"; $("#voile").hidden = false; $("#voile").style.background = "transparent";
  m.onclick = (ev) => { const k = ev.target.dataset.k; if (k === undefined || entrees[k].off) return; fermerFenetres(); entrees[k].action(); };
}

function dialogue(html, brancher) {
  const d = $("#dialogue");
  d.innerHTML = html; d.hidden = false; $("#voile").hidden = false; $("#voile").style.background = "";
  d.querySelector(".d-titre i").onclick = fermerFenetres;
  brancher(d);
}

function dialogueFichiers() {
  const liste = Object.keys(FICHIERS);
  let sel = -1;
  dialogue(`<div class="d-titre">Ajouter des documents à l'agenda<i>✕</i></div><div class="d-corps">
    <div class="d-chemin">Documents publics › VideoPsalm › Images de l'église</div>
    <ul class="d-liste">${liste.map((k, i) => `<li data-i="${i}"><span class="ic ${FICHIERS[k].type === "video" ? "ic-video" : "ic-image"}"></span>${FICHIERS[k].nom}</li>`).join("")}</ul>
    <div class="d-bas"><span>Nom du fichier :</span><input id="dNom" readonly><button class="prim" id="dOk">Ouvrir</button><button id="dAnnuler">Annuler</button></div></div>`, (d) => {
    const ouvrir = () => {
      if (sel < 0) return;
      fermerFenetres();
      S.agenda.push(fichier(liste[sel])); S.enregistre = false; maj();
    };
    let dernier = 0;
    d.querySelector(".d-liste").onclick = (ev) => {
      const li = ev.target.closest("li"); if (!li) return;
      const i = +li.dataset.i, double = i === sel && Date.now() - dernier < 450;
      sel = i; dernier = Date.now();
      d.querySelectorAll(".d-liste li").forEach((x) => x.classList.toggle("sel", +x.dataset.i === sel));
      d.querySelector("#dNom").value = FICHIERS[liste[sel]].nom;
      if (double) ouvrir();
    };
    d.querySelector("#dOk").onclick = ouvrir;
    d.querySelector("#dAnnuler").onclick = fermerFenetres;
  });
}

function dialogueEnregistrer() {
  const nom = dimanche();  // VideoPsalm propose la date du dimanche
  dialogue(`<div class="d-titre">Enregistrer l'agenda<i>✕</i></div><div class="d-corps">
    <div class="d-chemin">Documents › Agendas</div>
    <ul class="d-liste" style="height:110px">${S.agendasRecents.map((a) => `<li><span class="ic ic-agenda"></span>${a.nom}.vpagd</li>`).join("")}</ul>
    <div class="d-bas"><span>Nom du fichier :</span><input id="dNom" value="${nom}"><button class="prim" id="dOk">Enregistrer</button><button id="dAnnuler">Annuler</button></div></div>`, (d) => {
    const ok = () => {
      const n = d.querySelector("#dNom").value.trim() || nom;
      S.nomAgenda = n; S.enregistre = true;
      if (!S.agendasRecents.some((a) => a.nom === n)) S.agendasRecents.unshift({ nom: n, items: () => S.agenda.slice() });
      fermerFenetres(); toast("info", "Agenda enregistré", `${n}.vpagd`); maj();
    };
    d.querySelector("#dOk").onclick = ok;
    d.querySelector("#dAnnuler").onclick = fermerFenetres;
    d.querySelector("#dNom").onkeydown = (e) => { if (e.key === "Enter") ok(); };
    setTimeout(() => d.querySelector("#dNom").select(), 30);
  });
}

function ouvrirAgenda(a) {
  S.agenda = a.items(); S.nomAgenda = a.nom; S.enregistre = true;
  S.selAgenda = -1; S.charge = null; S.selDiapo = -1;
  maj();
}

/* ================= Son : voix de synthèse et orgue =================
   Les voix sont celles du système (Windows, Android, iPhone) : le pasteur, le chantre, le lecteur
   parlent ; pendant les attentes, le lecteur lit vraiment le verset affiché et le chœur « chante »
   (voix qui dit les paroles sur un accompagnement d'orgue). L'étape suivante attend la fin. */
const SON = { actif: localStorage.getItem("formation-son") !== "0", voix: [], parle: false };
const VOIX_ROLE = {
  Pasteur: { n: 0, hauteur: 0.8, vitesse: 0.95 }, Chantre: { n: 1, hauteur: 1.15, vitesse: 1.02 },
  Lecteur: { n: 2, hauteur: 1, vitesse: 0.92 }, Responsable: { n: 1, hauteur: 1.05, vitesse: 1.05 },
  Formateur: { n: 0, hauteur: 1, vitesse: 1 }, Chœur: { n: 1, hauteur: 1.25, vitesse: 0.82 },
};
function chargerVoix() {
  if (!window.speechSynthesis) return;
  const fr = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("fr"));
  // les voix « naturelles » (Edge) d'abord : elles sont bien plus agréables
  SON.voix = fr.sort((a, b) => /natural|neural/i.test(b.name) - /natural|neural/i.test(a.name));
}
if (window.speechSynthesis) { chargerVoix(); speechSynthesis.onvoiceschanged = chargerVoix; }

function dire(texte, role, fin) {
  texte = (texte || "").replace(/\([^)]*\)/g, "").replace(/[«»]/g, "").trim();
  if (!SON.actif || !window.speechSynthesis || !texte) { if (fin) fin(); return; }
  const u = new SpeechSynthesisUtterance(texte);
  const r = VOIX_ROLE[role] || VOIX_ROLE.Formateur;
  u.lang = "fr-FR";
  if (SON.voix.length) u.voice = SON.voix[r.n % SON.voix.length];
  u.pitch = r.hauteur; u.rate = r.vitesse;
  let fini = false;
  const terminer = () => { if (fini) return; fini = true; SON.parle = false; if (fin) fin(); };
  u.onend = terminer; u.onerror = terminer;
  // sécurité : certains navigateurs n'annoncent jamais la fin
  setTimeout(terminer, 3000 + (texte.split(/\s+/).length / 2.2) * 1000 / r.vitesse * 1.6);
  SON.parle = true;
  speechSynthesis.speak(u);
}

const ORGUE = { ctx: null, sortie: null, minuteur: null };
const ACCORDS = [[196, 247, 294], [262, 330, 392], [294, 370, 440], [196, 247, 294], [220, 262, 330], [262, 330, 392], [294, 370, 440], [196, 247, 392]];
function orgue(jouer) {
  if (!jouer || !SON.actif) {
    clearInterval(ORGUE.minuteur); ORGUE.minuteur = null;
    if (ORGUE.sortie) { const g = ORGUE.sortie; g.gain.setTargetAtTime(0, ORGUE.ctx.currentTime, 0.4); setTimeout(() => g.disconnect(), 2000); ORGUE.sortie = null; }
    return;
  }
  if (ORGUE.minuteur) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ORGUE.ctx = ORGUE.ctx || new AC();
  ORGUE.ctx.resume?.();
  const c = ORGUE.ctx, g = c.createGain(), filtre = c.createBiquadFilter();
  filtre.type = "lowpass"; filtre.frequency.value = 1400;
  g.gain.value = 0; g.gain.setTargetAtTime(0.05, c.currentTime, 0.5);
  filtre.connect(g); g.connect(c.destination); ORGUE.sortie = g;
  let k = 0;
  const accord = () => {
    if (!ORGUE.sortie) return;
    const t = c.currentTime;
    for (const f of [...ACCORDS[k % ACCORDS.length], ACCORDS[k % ACCORDS.length][0] / 2]) {
      for (const [type, mult, vol] of [["triangle", 1, 0.5], ["sine", 2, 0.18]]) {
        const o = c.createOscillator(), e = c.createGain();
        o.type = type; o.frequency.value = f * mult;
        e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vol, t + 0.25); e.gain.setValueAtTime(vol, t + 2.2); e.gain.linearRampToValueAtTime(0, t + 2.6);
        o.connect(e); e.connect(filtre); o.start(t); o.stop(t + 2.7);
      }
    }
    k++;
  };
  accord(); ORGUE.minuteur = setInterval(accord, 2400);
}

function taire() { window.speechSynthesis?.cancel(); SON.parle = false; orgue(false); }

const PRIERE = "Seigneur, nous te remercions pour ce jour et pour ta présence au milieu de nous. Bénis ce culte et chacun de nous. Amen.";
const PREDICATION = "Mes frères et sœurs, ce matin, je voudrais vous parler de la fidélité de Dieu, qui ne change pas.";

// Ce qu'on entend pendant une attente : ce qui est à l'écran, chanté ou lu
function ambiance(e) {
  window.speechSynthesis?.cancel();  // le geste est fait : on passe à ce qui se passe dans la salle
  const quoi = e.chorale || "";
  if (/prie/.test(quoi)) return dire(PRIERE, "Pasteur", () => (SON.fin = true));
  if (/prédication/i.test(quoi)) return dire(PREDICATION, "Pasteur", () => (SON.fin = true));
  if (/témoignage/i.test(quoi)) { orgue(true); setTimeout(() => { orgue(false); SON.fin = true; }, 6000); return; }
  const o = sortieSalle();
  const texte = o.t === "texte" ? o.item?.diapos[o.i]?.texte : "";
  if (o.item?.type === "bible" && texte) return dire(texte, "Lecteur", () => (SON.fin = true));
  if (o.item?.type === "chant" && texte) {
    orgue(true);
    return dire(texte.replace(/\n/g, ", "), "Chœur", () => { orgue(false); SON.fin = true; });
  }
  SON.fin = true;
}

function majBoutonSon() {
  $("#jSon").textContent = SON.actif ? "🔊" : "🔇";
  $("#jSon").title = SON.actif ? "Couper le son" : "Mettre le son (voix et orgue)";
}
$("#jSon").onclick = () => {
  SON.actif = !SON.actif; localStorage.setItem("formation-son", SON.actif ? "1" : "0");
  if (!SON.actif) { taire(); SON.fin = true; }
  majBoutonSon();
};
majBoutonSon();

/* ================= Le jeu ================= */
const AVATARS = { Chantre: "🎤", Pasteur: "📖", Lecteur: "📜", Responsable: "🧑‍💼", Formateur: "🎓" };
const J = { m: null, k: -1, etat: "repos", points: 0, max: 0, fautes: [], debut: 0, debutEtape: 0, finAttente: 0, fautesEtape: 0, indice: false, cle: null, halo: [] };

const voit = (id, i) => (S, o) => o.t === "texte" && o.item.id === id && o.i === i;
const voitVerset = (livre, ch, v) => (S, o) => o.t === "texte" && o.item.type === "bible" && o.item.livre === livre && o.item.ch === ch && o.item.diapos[o.i].n === v;
const voitMedia = (id) => (S, o) => o.t === "media" && o.item.id === id;
const dansAgenda = (f) => S.agenda.some(f);
const lignAgenda = (id) => () => { const i = S.agenda.findIndex((x) => x.id === id); return i >= 0 ? `#agenda li[data-i="${i}"]` : "#zAgenda"; };
const ligneDiapo = (i) => `#diapos li[data-i="${i}"]`;

const MISSIONS = [
  {
    id: "m1", titre: "Premiers pas", tuto: true,
    resume: "Allumer la projection, afficher un chant strophe par strophe, l'écran noir pour la prière, une lecture de la Bible.",
    intro: "Les éléments à toucher s'entourent en orange. Regardez toujours la zone 6 en bas à droite : c'est ce que voit l'assemblée.",
    preparer() { S.agenda = [chant(329), bible("Jean", 3, 16, 17)]; S.nomAgenda = dimanche(); S.enregistre = true; },
    etapes: [
      { qui: "Responsable", dit: "Le culte commence. Allume la projection.", but: "Cliquez sur Projeter, ou Ctrl+P.", ok: (S) => S.projette, cible: "#bProjeter", libre: true,
        bravo: "Le fond de l'église apparaît sur les projecteurs. Tant que Projeter n'est pas allumé, la salle voit le bureau de Windows." },
      { qui: "Chantre", dit: "Nous allons chanter le 329, « Dans mon âme un beau soleil brille ».", but: "Cliquez sur le chant dans l'agenda (zone 1).", ok: (S) => S.charge?.id === "c329", cible: lignAgenda("c329"), libre: true,
        bravo: "Le chant est chargé : ses paroles (zone 3) et ses diapositives (zone 4) s'affichent. Rien n'a encore changé à l'écran." },
      { qui: "Chantre", dit: "Première strophe !", but: "Cliquez sur la diapositive S1 (zone 4).", ok: voit("c329", 0), cible: ligneDiapo(0),
        bravo: "Cliquer sur une diapositive l'envoie tout de suite à l'écran." },
      { attente: 6, chorale: "Le chœur chante la strophe 1…", qui: "Chantre", dit: "Refrain !", but: "Cliquez sur Suivant (la flèche bleue).", ok: voit("c329", 1), cible: "#bSuivant", temps: 6,
        bravo: "Suivant passe à la diapositive d'après. Attendez que le chœur commence la partie suivante, pas avant." },
      { attente: 6, chorale: "Le chœur chante le refrain…", qui: "Chantre", dit: "Deuxième strophe !", but: "Suivant.", ok: voit("c329", 2), cible: "#bSuivant", temps: 6 },
      { qui: "Pasteur", dit: "Prions ensemble.", but: "Écran noir : bouton lune, ou Ctrl+W.", ok: (S, o) => o.t === "noir", cible: "#bNoir",
        bravo: "Pendant la prière, rien à l'écran. Ctrl+W est aussi le moyen le plus rapide de cacher une erreur." },
      { attente: 4, chorale: "Le pasteur prie…", qui: "Pasteur", dit: "Amen. Lisons Jean 3, versets 16 et 17.", but: "L'écran reste noir : cliquez sur le passage dans l'agenda, puis sur le verset 16.",
        ok: (S, o) => o.t === "noir" && S.charge?.type === "bible" && S.selDiapo === 0, cible: () => (S.charge?.type === "bible" ? ligneDiapo(0) : lignAgenda("b:Jean:3:16-17")()), temps: 15,
        bravo: "Préparer pendant l'écran noir évite que l'assemblée voie le chant revenir." },
      { qui: "Lecteur", dit: "Je suis prêt.", but: "Rallumez l'écran : Ctrl+W (ou le bouton lune).", ok: voitVerset("Jean", 3, 16), cible: "#bNoir" },
      { attente: 6, chorale: "Le lecteur lit le verset 16…", qui: "Lecteur", dit: "« … afin que quiconque croit en lui ne périsse point… » Verset 17.", but: "Suivant.", ok: voitVerset("Jean", 3, 17), cible: "#bSuivant", temps: 6 },
      { qui: "Responsable", dit: "C'est la fin du culte, merci !", but: "Arrêtez la projection : Ctrl+P.", ok: (S) => !S.projette, cible: "#bProjeter", libre: true,
        bravo: "Après le culte : enregistrer l'agenda si on a ajouté quelque chose, fermer VideoPsalm, éteindre les projecteurs puis le PC." },
    ],
  },
  {
    id: "m2", titre: "Préparer l'agenda",
    resume: "Retirer l'ancien, chercher des chants par numéro et par paroles, une lecture biblique, une image, puis enregistrer.",
    intro: "On prépare l'agenda avant le culte (la veille ou 30 minutes avant) pour ne rien chercher pendant le culte. La projection reste éteinte.",
    preparer() { S.agenda = [chant(80), fichier("noel")]; S.nomAgenda = dimanche(-1); S.enregistre = true; S.agendasRecents = [{ nom: dimanche(-1), items: () => [chant(80), fichier("noel")] }]; },
    etapes: [
      { qui: "Responsable", dit: "Voici l'agenda de dimanche dernier. On repart de lui.", but: "Retirez l'annonce « Veillée de Noël » : cliquez dessus, puis sur la croix rouge.", ok: () => !dansAgenda((x) => x.id === "img-noel"), cible: () => (S.charge?.id === "img-noel" ? "#bSupprimer" : lignAgenda("img-noel")()), libre: true, temps: 20 },
      { qui: "Chantre", dit: "Le premier chant, c'est le 180.", but: "Recueils (Alt+R), tapez 180 dans la recherche, cliquez sur le chant, puis Ajouter (Inser).", ok: () => dansAgenda((x) => x.id === "c180"),
        cible: () => (S.charge?.id === "c180" ? "#bAjouter" : $("#recherche").value.trim() === "180" ? '#resultats li[data-k="0"]' : "#recherche"), libre: true, temps: 30,
        bravo: "« Torrents d'amour et de grâce » est dans l'agenda. Le numéro est le moyen le plus rapide." },
      { qui: "Chantre", dit: "Ensuite, celui qui dit « plus près de toi ». Je ne connais pas le numéro.", but: "Tapez des mots des paroles ou du titre, puis Ajouter.", ok: () => dansAgenda((x) => x.id === "c148"), cible: () => (S.charge?.id === "c148" ? "#bAjouter" : "#recherche"), libre: true, temps: 40,
        bravo: "Quelques mots suffisent. Le même chant existe parfois dans plusieurs recueils : regardez le nom du recueil." },
      { qui: "Lecteur", dit: "Je lirai le Psaume 23, versets 1 à 4.", but: "Bibles (Alt+B), tapez Psaumes 23:1-4 (ou Ps 23:1-4), cliquez sur le résultat, puis Ajouter.",
        ok: () => dansAgenda((x) => x.type === "bible" && x.livre === "Psaumes" && x.ch === 23 && x.v1 === 1 && x.v2 === 4),
        cible: () => (S.onglet !== "bibles" ? "#tBibles" : S.charge?.type === "bible" ? "#bAjouter" : "#recherche"), libre: true, temps: 40,
        bravo: "Chaque verset devient une diapositive : on avance au rythme du lecteur." },
      { qui: "Responsable", dit: "Il faut aussi l'annonce du repas fraternel.", but: "Le + vert à droite de l'agenda, Ajouter un document, puis l'image « Repas fraternel ».", ok: () => dansAgenda((x) => x.id === "img-repas"), cible: "#bAjouterDoc", libre: true, temps: 30 },
      { qui: "Responsable", dit: "Parfait. N'oublie pas de l'enregistrer !", but: "La disquette (ou Ctrl+S). Gardez le nom proposé : la date du dimanche.", ok: (S) => S.enregistre && S.nomAgenda !== dimanche(-1), cible: "#bEnregistrer", libre: true, temps: 20,
        bravo: "Le dimanche, le dossier jaune ouvre l'agenda du jour (il est aussi dans « Agendas récents »)." },
    ],
  },
  {
    id: "m3", titre: "Le culte du dimanche",
    resume: "Un culte complet en temps réel : accueil, chant, prière, lecture, annonces, vidéo, prédication.",
    intro: "Pas d'aide automatique cette fois (le bouton Indice reste là, mais il coûte des points). Suivez le rythme du chœur et du lecteur : ni trop tôt, ni trop tard.",
    preparer() {
      S.agendasRecents = [
        { nom: dimanche(), items: () => [fichier("bienvenue"), chant(329), bible("Psaumes", 23, 1, 4), fichier("repas"), fichier("camp"), chant(180)] },
        { nom: dimanche(-1), items: () => [chant(80), fichier("noel")] },
      ];
    },
    etapes: [
      { qui: "Responsable", dit: "Les gens arrivent. Ouvre l'agenda de ce dimanche.", but: `Dossier jaune, puis l'agenda ${dimanche()}.`, ok: (S) => S.nomAgenda === dimanche(), cible: "#bOuvrir", libre: true, temps: 20 },
      { qui: "Responsable", dit: "Mets l'image de bienvenue à l'écran.", but: "Projeter, puis l'image (double-clic dans l'agenda, ou clic puis diapositive).", ok: voitMedia("img-bienvenue"), libre: true, temps: 20 },
      { qui: "Chantre", dit: "Levons-nous pour chanter le 329 !", but: "Strophe 1.", ok: voit("c329", 0), temps: 12 },
      { attente: 7, chorale: "Le chœur chante la strophe 1…", qui: "Chantre", dit: "Refrain !", ok: voit("c329", 1), temps: 5 },
      { attente: 7, chorale: "Le chœur chante le refrain…", qui: "Chantre", dit: "Strophe 2 !", ok: voit("c329", 2), temps: 5 },
      { attente: 7, chorale: "Le chœur chante la strophe 2…", qui: "Chantre", dit: "Refrain !", ok: voit("c329", 3), temps: 5 },
      { attente: 6, chorale: "Le chœur termine le refrain…", qui: "Pasteur", dit: "Inclinons-nous pour prier.", ok: (S, o) => o.t === "noir", temps: 5 },
      { attente: 5, chorale: "Le pasteur prie…", qui: "Lecteur", dit: "Amen. Psaume 23, je commence.", but: "Afficher le verset 1 sans que l'assemblée revoie le chant.", ok: voitVerset("Psaumes", 23, 1), temps: 15,
        faute: "L'assemblée a revu le chant : on prépare la lecture pendant l'écran noir, puis Ctrl+W." },
      { attente: 6, chorale: "Le lecteur lit le verset 1…", qui: "Lecteur", dit: "Verset 2.", ok: voitVerset("Psaumes", 23, 2), temps: 5 },
      { attente: 6, chorale: "Le lecteur lit le verset 2…", qui: "Lecteur", dit: "Verset 3.", ok: voitVerset("Psaumes", 23, 3), temps: 5 },
      { attente: 6, chorale: "Le lecteur lit le verset 3…", qui: "Lecteur", dit: "Verset 4.", ok: voitVerset("Psaumes", 23, 4), temps: 5 },
      { attente: 6, chorale: "Le lecteur termine…", qui: "Responsable", dit: "Les annonces : le repas fraternel.", ok: voitMedia("img-repas"), temps: 12 },
      { question: { q: "Avant de passer la vidéo du camp de jeunes avec le son, que faut-il faire ?", choix: [
          "Rien, le son passe tout seul par le projecteur",
          "Brancher le jack du PC sur la table de mixage, prévenir la personne au son, monter le volume de Windows",
          "Monter le volume du projecteur au maximum",
        ], bon: 1, explication: "Le son passe par la table de mixage : jack branché, tranche ouverte par la personne au son, volume de Windows vers 80 %. Après la vidéo, on débranche le jack (sinon les sons de Windows partent dans la salle)." } },
      { qui: "Responsable", dit: "C'est bon pour le son. Envoie la vidéo !", but: "Affichez la vidéo, puis lancez-la : F5 (ou ▶).", ok: (S, o) => voitMedia("vid-camp")(S, o) && S.video.lecture, libre: true, temps: 15 },
      { attente: 10, chorale: "La vidéo passe…", qui: "Pasteur", dit: "Merci les jeunes. Ouvrons nos cœurs pour la prédication.", but: "Pas de texte pendant la prédication.", ok: (S, o) => o.t === "noir", temps: 6 },
      { attente: 8, chorale: "La prédication…", qui: "Chantre", dit: "Pour finir, le chant 180 !", ok: voit("c180", 0), temps: 15, faute: "Préparez le chant pendant l'écran noir, puis Ctrl+W." },
      { attente: 7, chorale: "Le chœur chante la strophe 1…", qui: "Chantre", dit: "Refrain !", ok: voit("c180", 1), temps: 5 },
      { attente: 7, chorale: "Le chœur chante le refrain…", qui: "Responsable", dit: "Le culte est fini, merci à toi.", but: "Arrêtez la projection.", ok: (S) => !S.projette, libre: true, temps: 10 },
    ],
  },
  {
    id: "m4", titre: "Les imprévus",
    resume: "Un verset cité sans prévenir, un chant hors agenda, un écran figé, le texte à masquer, la projection coupée.",
    intro: "Le culte ne suit pas toujours l'agenda. Gardez votre calme : il y a un bouton pour chaque situation.",
    preparer() { S.agenda = [chant(329), chant(68)]; S.nomAgenda = dimanche(); S.enregistre = true; S.projette = true; },
    etapes: [
      { qui: "Chantre", dit: "On commence par le 329.", but: "Strophe 1.", ok: voit("c329", 0), temps: 15 },
      { attente: 5, chorale: "Le chœur chante…", qui: "Pasteur", dit: "Comme le dit Romains 8:28… (il n'était pas prévu !)", but: "Le chant reste à l'écran pendant que vous cherchez Romains 8:28 dans Bibles.",
        ok: (S) => S.charge?.type === "bible" && S.charge.livre === "Romains" && S.charge.ch === 8 && S.charge.v1 <= 28 && S.charge.v2 >= 28,
        cible: () => (S.bouclier ? (S.onglet === "bibles" ? "#recherche" : "#tBibles") : "#bBouclier"), temps: 25, garder: true,
        faute: "L'assemblée a vu votre recherche. D'abord le Bouclier (Ctrl+D) : l'écran ne bouge plus pendant que vous cherchez.",
        bravo: "Avec le Bouclier, vous pouvez chercher et cliquer : l'assemblée garde le chant." },
      { qui: "Pasteur", dit: "« Toutes choses concourent au bien de ceux qui aiment Dieu. »", but: "Envoyez le verset à l'écran : retirez le Bouclier (Ctrl+D), ou ajoutez-le et double-cliquez dans l'agenda.", ok: voitVerset("Romains", 8, 28), libre: true, cible: "#bBouclier", temps: 15 },
      { attente: 5, chorale: "Le pasteur explique le verset…", qui: "Chantre", dit: "On reprend le refrain du 329 !", ok: voit("c329", 1), libre: true, cible: lignAgenda("c329"), temps: 15 },
      { attente: 5, chorale: "Le chœur chante le refrain…", qui: "Chantre", dit: "Chantons « Torrents d'amour », le 180 ! (il n'est pas dans l'agenda)", but: "Trouvez-le dans Recueils et affichez la strophe 1.", ok: voit("c180", 0), libre: true, temps: 30 },
      { attente: 6, chorale: "Le chœur chante la strophe 1…", avant() { S.figeO = sortieSalle(); S.fige = true; },
        qui: "Chantre", dit: "Refrain ! … Hé, l'écran ne bouge plus !", but: "Trouvez pourquoi l'écran de la salle est bloqué et affichez le refrain.", ok: (S, o) => !S.fige && voit("c180", 1)(S, o), libre: true, cible: "#bFiger", temps: 20,
        bravo: "Le flocon (Figer, Ctrl+R) était allumé : l'écran projeté était gelé. On l'éteint et tout repart." },
      { attente: 5, chorale: "Le chœur chante le refrain…", qui: "Pasteur", dit: "Sœur Marie va témoigner. Garde le beau fond, mais sans les paroles.", but: "Masquez le texte en gardant le fond : Ctrl+T.", ok: (S, o) => o.t === "fond" && S.texteCache, cible: "#bTexte", temps: 10 },
      { attente: 6, chorale: "Le témoignage…", qui: "Chantre", dit: "On termine avec le refrain.", but: "Remettez le texte (Ctrl+T).", ok: voit("c180", 1), cible: "#bTexte", temps: 10 },
      { attente: 4, chorale: "Le chœur chante…", avant() { S.projette = false; },
        qui: "Responsable", dit: "Quelqu'un a touché le PC : on voit le bureau de Windows sur les projecteurs !", but: "Relancez la projection.", ok: (S, o) => S.projette && o.t !== "bureau", libre: true, cible: "#bProjeter", temps: 10,
        bravo: "Ctrl+P relance la projection là où elle en était." },
    ],
  },
  {
    id: "m5", titre: "Dépannage",
    resume: "Huit situations de panne. Pour chacune, le bon réflexe, comme sur la fiche posée à côté du PC.",
    intro: "Une question à la fois. Après chaque réponse, l'explication s'affiche.",
    preparer() {},
    etapes: [
      { question: { q: "Rien ne s'affiche sur les projecteurs. Par quoi commencer ?", choix: ["Redémarrer le PC", "Vérifier que les projecteurs sont allumés et sur la bonne source HDMI", "Réinstaller VideoPsalm"], bon: 1,
        explication: "D'abord les projecteurs (allumés, bonne source HDMI), puis le câble HDMI du PC et l'alimentation du splitter. Sur le PC : Windows+P, puis Étendre." } },
      { question: { q: "Un seul des deux projecteurs marche.", choix: ["Le PC est en panne", "Vérifier le câble entre le splitter et ce projecteur, et la source du projecteur", "Appuyer sur Ctrl+P"], bon: 1,
        explication: "Si un projecteur marche, le PC va bien. Le problème est entre le splitter et l'autre projecteur." } },
      { question: { q: "VideoPsalm projette sur l'écran du PC au lieu des projecteurs.", choix: ["Ctrl+P pour arrêter, puis Windows+P et choisir Étendre", "Débrancher le splitter", "Ctrl+W"], bon: 0,
        explication: "Ctrl+P arrête la projection. Windows+P, Étendre : les projecteurs deviennent un deuxième écran. Puis Ctrl+P à nouveau." } },
      { question: { q: "La vidéo passe mais il n'y a pas de son dans la salle.", choix: ["Monter le son du projecteur", "Vérifier le jack PC ↔ table, la tranche ouverte à la table, le volume de Windows", "Relancer la vidéo trois fois"], bon: 1,
        explication: "Le son de la vidéo passe par la table de mixage. Jack bien branché, tranche ouverte, volume de Windows monté et pas coupé." } },
      { question: { q: "L'écran projeté ne change plus, même en cliquant sur les diapositives.", choix: ["Ctrl+R (Figer est peut-être allumé), puis Ctrl+W deux fois", "Fermer VideoPsalm tout de suite", "Débrancher le HDMI"], bon: 0,
        explication: "Le flocon (Figer) gèle l'écran projeté. Ctrl+R le retire. Si ça ne suffit pas, Ctrl+W deux fois." } },
      { question: { q: "VideoPsalm ne répond plus du tout.", choix: ["Éteindre le PC avec le bouton", "Attendre 30 secondes ; sinon Ctrl+Maj+Échap, VideoPsalm, Fin de tâche, puis relancer et rouvrir l'agenda du jour", "Débrancher les projecteurs"], bon: 1,
        explication: "On laisse d'abord une chance au logiciel. Sinon le Gestionnaire des tâches, puis on relance VideoPsalm et on rouvre l'agenda (dossier jaune, Agendas récents)." } },
      { question: { q: "Le pasteur cite un verset qui n'est pas dans l'agenda. Premier geste ?", choix: ["Chercher le verset tout de suite", "Ctrl+D (Bouclier) : l'écran ne bouge plus pendant la recherche", "Ctrl+P"], bon: 1,
        explication: "Le Bouclier protège l'écran. On cherche, on ajoute, puis on retire le Bouclier ou on double-clique dans l'agenda." } },
      { question: { q: "La vidéo est finie. Et maintenant ?", choix: ["Rien de spécial", "Débrancher le jack : sinon les sons de Windows partent dans la salle", "Éteindre la table de mixage"], bon: 1,
        explication: "Un son de notification Windows dans la sono en pleine prière, c'est vite arrivé. On débranche le jack après la vidéo." } },
    ],
  },
];

const PRENOM_CLE = "formation-projection";
const scores = () => JSON.parse(localStorage.getItem(PRENOM_CLE) || "{}");
const etoilesTexte = (n) => "★".repeat(n) + `<span class="vide">${"★".repeat(3 - n)}</span>`;

function afficherMenu() {
  taire();
  J.m = null; J.etat = "repos";
  const sc = scores();
  const e = $("#ecranJeu");
  e.innerHTML = `<div class="boite">
    <h1>Formation à la projection</h1>
    <div class="sous">Église Bethesda · s'entraîner sur VideoPsalm sans risque pour le culte</div>
    <div class="or"></div>
    <div class="missions">
      ${MISSIONS.map((m, i) => `<div class="carte-m" data-m="${i}"><span class="num">Mission ${i + 1}</span><b>${m.titre}</b><p>${m.resume}</p><span class="etoiles">${etoilesTexte(sc[m.id]?.etoiles || 0)}</span></div>`).join("")}
      <div class="carte-m" data-m="libre"><span class="num">Entraînement</span><b>Mode libre</b><p>Tout l'agenda d'un culte, sans consignes ni points. Pour essayer chaque bouton.</p><span class="etoiles">&nbsp;</span></div>
    </div>
    <div class="bas-menu"><button class="bouton" id="bAide">Comment jouer</button></div>
  </div>`;
  e.hidden = false;
  e.querySelectorAll(".carte-m").forEach((c) => (c.onclick = () => (c.dataset.m === "libre" ? modeLibre() : introMission(+c.dataset.m))));
  $("#bAide").onclick = aide;
}

function aide() {
  panneau(`<h2>Comment jouer</h2>
    <p>La fenêtre reprend VideoPsalm : l'agenda (1), Recueils et Bibles (2), les paroles (3), les diapositives (4), les boutons de projection (5) et l'aperçu (6), qui montre ce que voit l'assemblée.</p>
    <p>En haut, une personne du culte vous parle. Faites ce qu'elle demande, <b>au bon moment</b>. Chaque étape rapporte jusqu'à 100 points. On en perd quand l'assemblée voit quelque chose qu'elle ne devait pas voir, quand on est lent, ou quand on prend un indice.</p>
    <p>Les raccourcis marchent comme dans VideoPsalm : <kbd>Ctrl+P</kbd> Projeter, <kbd>Ctrl+W</kbd> écran noir, <kbd>Ctrl+T</kbd> texte, <kbd>Ctrl+D</kbd> Bouclier, <kbd>Ctrl+R</kbd> Figer, <kbd>Ctrl+F</kbd> rechercher, <kbd>Alt+R</kbd> Recueils, <kbd>Alt+B</kbd> Bibles, <kbd>Inser</kbd> Ajouter, <kbd>Échap</kbd> effacer la recherche, <kbd>F5</kbd> vidéo, <kbd>Ctrl+S</kbd> enregistrer.</p>
    <p>Sur téléphone ou tablette, tout se fait avec les boutons : la barre du bas pour la projection, les onglets Culte, Chercher et Paroles pour le reste. Touchez deux fois vite un élément de l'agenda pour l'envoyer à l'écran.</p>
    ${APP ? "" : `<p style="color:#b5481f">Dans un navigateur, <kbd>Ctrl+W</kbd> et <kbd>Ctrl+T</kbd> ferment ou ouvrent un onglet. Cliquez sur <b>⛶ Plein écran</b> en haut : dans Chrome et Edge, tous les raccourcis marchent alors comme dans VideoPsalm (pour sortir, gardez <kbd>Échap</kbd> appuyé). Sinon, utilisez les boutons à l'écran.</p>`}`,
  [["Fermer", true, afficherMenu]]);
}

function panneau(html, boutons) {
  $("#toasts").innerHTML = "";
  const e = $("#ecranJeu");
  e.innerHTML = `<div class="boite"><div class="panneau">${html}<div class="actions">${boutons.map((b, i) => `<button data-b="${i}" class="${b[1] ? "prim" : ""}">${b[0]}</button>`).join("")}</div></div></div>`;
  e.hidden = false;
  e.querySelectorAll(".actions button").forEach((b) => (b.onclick = () => boutons[+b.dataset.b][2]()));
}

function introMission(i) {
  const m = MISSIONS[i];
  panneau(`<h2>Mission ${i + 1} · ${m.titre}</h2><p>${m.resume}</p><p>${m.intro}</p>`,
    [["Menu", false, afficherMenu], ["Commencer", true, () => lancerMission(i)]]);
}

function lancerMission(i) {
  const m = MISSIONS[i];
  S = etatInitial(); m.preparer();
  $("#recherche").value = "";
  Object.assign(J, { m, i, k: -1, etat: "repos", points: 0, max: 0, fautes: [], debut: Date.now(), cle: null, halo: [] });
  $("#jPoints").textContent = "0"; $("#jChrono").textContent = "0:00"; $("#toasts").innerHTML = "";
  $("#ecranJeu").hidden = true;
  $("#jMission").textContent = `Mission ${i + 1} · ${m.titre}`;
  maj(); J.cle = cle(sortieSalle());
  etapeSuivante();
}

function modeLibre() {
  S = etatInitial();
  S.agenda = [fichier("bienvenue"), chant(329), bible("Jean", 3, 16, 17), bible("Psaumes", 23), fichier("repas"), fichier("camp"), chant(180), chant(68)];
  S.nomAgenda = dimanche(); S.enregistre = true;
  S.agendasRecents = [{ nom: dimanche(), items: () => S.agenda.slice() }, { nom: dimanche(-1), items: () => [chant(80), fichier("noel")] }];
  Object.assign(J, { m: null, etat: "libre", halo: [] });
  $("#jPoints").textContent = "–"; $("#jChrono").textContent = "–"; $("#toasts").innerHTML = "";
  $("#ecranJeu").hidden = true;
  $("#jMission").textContent = "Mode libre"; $("#jEtape").textContent = "Sans consignes";
  parler("Formateur", "Essayez tout : Projeter, les diapositives, l'écran noir, le Bouclier, Figer, la recherche…", "Regardez l'aperçu (zone 6) après chaque geste.");
  $("#recherche").value = ""; chercher(); maj();
}

function parler(qui, dit, but) {
  $("#jAvatar").textContent = AVATARS[qui] || "🙂";
  $("#jQui").textContent = qui || "";
  $("#jDit").textContent = dit ? (qui === "Formateur" ? dit : `« ${dit} »`) : "";
  $("#jBut").textContent = but ? "→ " + but : "";
}

const etape = () => J.m?.etapes[J.k];

function etapeSuivante() {
  J.halo = []; appliquerHalo();
  J.k++;
  const e = etape();
  if (!e) return finMission();
  $("#jEtape").textContent = `Étape ${J.k + 1} sur ${J.m.etapes.length}`;
  J.fautesEtape = 0; J.indice = false;
  J.cle = cle(sortieSalle());
  if (e.question) return poserQuestion(e);
  if (e.attente) {
    J.etat = "attente"; J.finAttente = Date.now() + e.attente * 1000; J.dureeAttente = e.attente * 1000;
    parler("Chantre", "", ""); $("#jDit").textContent = e.chorale || "…"; $("#jQui").textContent = "Écoutez";
    $("#jAvatar").textContent = "🎶"; $("#jBut").textContent = "Attendez le bon moment, sans toucher à l'écran.";
    $("#jAttente").classList.add("on");
    SON.fin = !SON.actif;
    if (SON.actif) ambiance(e);
  } else montrerEtape();
}

function montrerEtape() {
  const e = etape();
  J.etat = "etape"; J.debutEtape = Date.now(); J.max += 100;
  $("#jAttente").classList.remove("on");
  if (e.avant) { e.avant(); J.cle = cle(sortieSalle()); maj(); }
  parler(e.qui, e.dit, e.but);
  orgue(false); dire(e.dit, e.qui);
  if (J.m.tuto && e.cible) J.halo = [e.cible];
  appliquerHalo();
  verifier();
}

function faute(texte) {
  const e = etape();
  J.fautesEtape++;
  J.fautes.push({ quand: e.dit || e.chorale || "", texte });
  toast("faute", "Faute", texte, 7000);
}

function verifier() {
  if (!J.m || (J.etat !== "etape" && J.etat !== "attente")) return;
  const e = etape(), o = sortieSalle(), c = cle(o);
  if (c !== J.cle) {
    J.cle = c;
    if (J.etat === "attente") faute(`Trop tôt : l'assemblée a vu ${decrire(o)} pendant que ${(e.chorale || "").replace(/…$/, "").toLowerCase() || "le culte continuait"}.`);
    else if (!e.libre && (e.garder || !e.ok(S, o))) faute(e.faute || `L'assemblée a vu ${decrire(o)} au mauvais moment.`);
  }
  if (J.etat === "etape" && e.ok(S, o)) reussir();
}

function reussir() {
  const e = etape();
  J.etat = "bravo";
  const secondes = (Date.now() - J.debutEtape) / 1000;
  const retard = Math.min(50, Math.max(0, secondes - (e.temps || 12)) * 4);
  const pts = Math.max(10, Math.round(100 - Math.min(3, J.fautesEtape) * 30 - (J.indice ? 25 : 0) - retard));
  J.points += pts;
  $("#jPoints").textContent = J.points;
  toast("", `Bien joué ! +${pts}`, e.bravo || "");
  J.halo = []; appliquerHalo();
  setTimeout(etapeSuivante, e.bravo ? 1400 : 700);
}

function poserQuestion(e) {
  J.etat = "question"; J.max += 100;
  const q = e.question;
  parler("Formateur", "Une question avant de continuer.", "");
  panneau(`<h2>Question</h2><div class="question">${q.q}</div><div class="choix">${q.choix.map((c, i) => `<button data-c="${i}">${c}</button>`).join("")}</div><div id="explication"></div>`, []);
  const e2 = $("#ecranJeu");
  e2.querySelectorAll(".choix button").forEach((b) => (b.onclick = () => {
    const i = +b.dataset.c, bon = i === q.bon;
    e2.querySelectorAll(".choix button").forEach((x) => { x.disabled = true; if (+x.dataset.c === q.bon) x.classList.add("bon"); });
    if (!bon) { b.classList.add("mauvais"); J.fautes.push({ quand: q.q, texte: q.explication }); }
    const pts = bon ? 100 : 0; J.points += pts; $("#jPoints").textContent = J.points;
    $("#explication").innerHTML = `<div class="explication"><b>${bon ? "Exact !" : "Pas tout à fait."}</b> ${q.explication}</div>
      <div class="actions"><button class="prim" id="bContinuer">Continuer</button></div>`;
    $("#bContinuer").onclick = () => { $("#ecranJeu").hidden = true; etapeSuivante(); };
  }));
}

function finMission() {
  taire();
  J.etat = "fin";
  const ratio = J.max ? J.points / J.max : 0;
  const etoiles = ratio >= 0.85 ? 3 : ratio >= 0.6 ? 2 : 1;
  const sc = scores();
  if (!sc[J.m.id] || sc[J.m.id].points < J.points) sc[J.m.id] = { points: J.points, etoiles: Math.max(etoiles, sc[J.m.id]?.etoiles || 0) };
  localStorage.setItem(PRENOM_CLE, JSON.stringify(sc));
  const duree = Math.round((Date.now() - J.debut) / 1000);
  const suivante = J.i + 1 < MISSIONS.length ? J.i + 1 : null;
  panneau(`<h2>Mission ${J.i + 1} terminée · ${J.m.titre}</h2>
    <div class="etoiles">${etoilesTexte(etoiles)}</div>
    <div class="gros-score">${J.points} <small style="font-size:20px;color:#888">/ ${J.max}</small></div>
    <p style="text-align:center;color:#666">en ${Math.floor(duree / 60)} min ${String(duree % 60).padStart(2, "0")} s · ${J.fautes.length ? J.fautes.length + " faute" + (J.fautes.length > 1 ? "s" : "") : "aucune faute"}</p>
    ${J.fautes.length ? `<div class="fautes"><b>À retenir</b><ul>${J.fautes.map((f) => `<li>${echap(f.texte)}</li>`).join("")}</ul></div>` : `<p style="text-align:center"><b>Parfait.</b> Vous êtes prêt(e) pour dimanche.</p>`}`,
    [["Menu", false, afficherMenu], ["Recommencer", false, () => lancerMission(J.i)], ...(suivante !== null ? [["Mission suivante", true, () => introMission(suivante)]] : [])]);
}

function demanderIndice() {
  const e = etape();
  if (!J.m) { toast("info", "Mode libre", "Pas d'indice ici : tout est permis."); return; }
  if (J.etat === "attente") { toast("info", "Patience", "Attendez que la personne vous parle. Ne touchez pas à l'écran."); return; }
  if (J.etat !== "etape") return;
  if (!e.cible) { toast("info", "Indice", e.but || "Relisez la demande en haut."); return; }
  if (!J.indice && !J.m.tuto) toast("info", "Indice (−25 points)", e.but || "");
  J.indice = !J.m.tuto;
  J.halo = [e.cible]; appliquerHalo();
}

function appliquerHalo() {
  document.querySelectorAll(".halo").forEach((x) => x.classList.remove("halo"));
  for (const c of J.halo) {
    const sel = typeof c === "function" ? c() : c;
    document.querySelectorAll(sel).forEach((x) => {
      x.classList.add("halo");
      // téléphone : si l'élément est dans un onglet fermé, on montre l'onglet à ouvrir
      const zone = MOBILE.matches && x.closest(".cadre");
      const p = zone && ONGLET_DE_ZONE[zone.id];
      if (p && p !== panneauMobile) document.querySelector(`#ongletsMobile [data-p="${p}"]`).classList.add("halo");
    });
  }
}

/* ================= Plein écran (navigateur) =================
   En plein écran, Chrome et Edge laissent la page prendre tout le clavier (Keyboard Lock) :
   Ctrl+W et Ctrl+T vont alors au jeu au lieu de fermer ou d'ouvrir un onglet. */
async function pleinEcran() {
  if (document.fullscreenElement) { navigator.keyboard?.unlock?.(); await document.exitFullscreen(); return; }
  try { await document.documentElement.requestFullscreen({ navigationUI: "hide" }); }
  catch { toast("info", "Plein écran impossible", "Le navigateur a refusé. Utilisez les boutons à l'écran."); return; }
  let verrou = false;
  try { if (navigator.keyboard?.lock) { await navigator.keyboard.lock(); verrou = true; } } catch { verrou = false; }
  toast("info", "Plein écran", verrou
    ? "Tous les raccourcis de VideoPsalm marchent, Ctrl+W et Ctrl+T compris. Pour sortir : gardez Échap appuyé."
    : "Ce navigateur garde Ctrl+W et Ctrl+T pour lui : utilisez les boutons à l'écran. Chrome et Edge les laissent au jeu.", 7000);
}
document.addEventListener("fullscreenchange", () => {
  $("#jPleinEcran").textContent = document.fullscreenElement ? "⛶ Sortir" : "⛶ Plein écran";
  if (!document.fullscreenElement) navigator.keyboard?.unlock?.();
});
$("#jPleinEcran").onclick = pleinEcran;
if (APP || !document.documentElement.requestFullscreen) $("#jPleinEcran").hidden = true;

/* ================= Téléphone ================= */
const MOBILE = matchMedia("(max-width: 900px)");
const ONGLET_DE_ZONE = { zAgenda: "culte", zDiapos: "culte", zRecherche: "chercher", zParoles: "paroles" };
let panneauMobile = "culte";
function majMobile() {
  document.body.classList.toggle("mobile", MOBILE.matches);
  document.body.dataset.panneau = panneauMobile;
  const bp = $("#boutonsProj");
  if (MOBILE.matches && bp.parentNode.id !== "barreMobile") $("#barreMobile").append(bp);
  if (!MOBILE.matches && bp.parentNode.id === "barreMobile") $("#zDiapos .diapos-corps").append(bp);
  // téléphone : les messages passent sur le haut de l'aperçu, pas sur les listes qu'on touche
  const t = $("#toasts");
  if (MOBILE.matches && t.parentNode.id !== "zApercu") $("#zApercu").append(t);
  if (!MOBILE.matches && t.parentNode.id === "zApercu") document.body.insertBefore(t, $("#vp"));
  document.querySelectorAll("#ongletsMobile button").forEach((b) => b.classList.toggle("actif", b.dataset.p === panneauMobile));
}
MOBILE.addEventListener("change", () => { majMobile(); appliquerHalo(); });
$("#ongletsMobile").onclick = (ev) => {
  const b = ev.target.closest("button"); if (!b) return;
  panneauMobile = b.dataset.p; majMobile(); appliquerHalo();
};

setInterval(() => {
  if (J.m && J.etat !== "repos" && J.etat !== "fin") {
    const s = Math.floor((Date.now() - J.debut) / 1000);
    $("#jChrono").textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }
  if (J.etat === "attente") {
    const reste = J.finAttente - Date.now();
    $("#jAttente i").style.width = `${100 - (100 * Math.max(0, reste)) / J.dureeAttente}%`;
    // avec le son, on attend aussi la fin du chant ou de la lecture (au plus 45 s)
    if (reste <= 0 && (SON.fin || reste < -45000)) { taire(); montrerEtape(); }
  }
  const it = S?.sortie?.item;
  if (it?.type === "video" && S.video.lecture) {
    S.video.t += 0.2;
    if (S.video.t >= it.duree) { S.video.t = it.duree; S.video.lecture = false; }
    maj();
  }
}, 200);

/* ================= Souris et clavier ================= */
let dernierClic = { cle: "", t: 0 };
function estDouble(c) { const d = dernierClic.cle === c && Date.now() - dernierClic.t < 450; dernierClic = { cle: c, t: d ? 0 : Date.now() }; return d; }

$("#agenda").onclick = (ev) => {
  const li = ev.target.closest("li"); if (!li) return;
  const i = +li.dataset.i;
  agir(estDouble("a" + i) ? "doubleAgenda" : "clicAgenda", i);
};
$("#diapos").onclick = (ev) => { const li = ev.target.closest("li"); if (li) agir("diapo", +li.dataset.i); };
$("#resultats").onclick = (ev) => {
  const li = ev.target.closest("li.res"); if (!li) return;
  const k = +li.dataset.k;
  const d = estDouble("r" + k);
  A.clicResultat(k);
  if (d) A.ajouter();
  maj();
};
$("#recherche").oninput = () => { chercher(); };
$("#bEffacer").onclick = () => { $("#recherche").value = ""; chercher(); };
$("#tRecueils").onclick = () => { S.onglet = "recueils"; chercher(); maj(); $("#recherche").focus(); };
$("#tBibles").onclick = () => { S.onglet = "bibles"; chercher(); maj(); $("#recherche").focus(); };
$("#bAjouter").onclick = () => agir("ajouter");
$("#bSupprimer").onclick = () => agir("supprimer");
$("#bSuivant").onclick = () => agir("suivant");
$("#bNoir").onclick = () => agir("noir");
$("#bTexte").onclick = () => agir("texte");
$("#bBouclier").onclick = () => agir("bouclier");
$("#bFiger").onclick = () => agir("figer");
$("#bProjeter").onclick = () => agir("projeter");
$("#bLecture").onclick = () => agir("lecture");
$("#bEnregistrer").onclick = dialogueEnregistrer;
$("#bAjouterDoc").onclick = (ev) => menu(ev.currentTarget, [
  { texte: "Ajouter un document…", action: dialogueFichiers },
  { texte: "YouTube (demande internet pendant le culte)", off: true },
]);
$("#bOuvrir").onclick = (ev) => menu(ev.currentTarget, [
  { texte: "Ouvrir un agenda…", action: () => { if (S.agendasRecents[0]) ouvrirAgenda(S.agendasRecents[0]); } },
  { titre: "Agendas récents" },
  ...(S.agendasRecents.length ? S.agendasRecents.map((a) => ({ texte: `📅 ${a.nom}`, action: () => ouvrirAgenda(a) })) : [{ texte: "(aucun)", off: true }]),
]);
$("#voile").onclick = fermerFenetres;
$("#jIndice").onclick = demanderIndice;
$("#jMenu").onclick = () => { if (!J.m || J.etat === "fin" || confirm("Quitter la mission en cours ?")) afficherMenu(); };

window.addEventListener("keydown", (ev) => {
  if (!$("#ecranJeu").hidden) return;
  if (!$("#dialogue").hidden || !$("#menuDeroulant").hidden) { if (ev.key === "Escape") fermerFenetres(); return; }
  const k = ev.key.toLowerCase();
  let fait = true;
  if (ev.ctrlKey && !ev.altKey) {
    if (k === "p") agir("projeter");
    else if (k === "w") agir("noir");
    else if (k === "t") agir("texte");
    else if (k === "d") agir("bouclier");
    else if (k === "r") agir("figer");
    else if (k === "s") dialogueEnregistrer();
    else if (k === "f") { $("#recherche").focus(); $("#recherche").select(); }
    else fait = false;
  } else if (ev.altKey && !ev.ctrlKey) {
    if (k === "r") $("#tRecueils").click();
    else if (k === "b") $("#tBibles").click();
    else fait = false;
  } else if (ev.key === "Insert") agir("ajouter");
  else if (ev.key === "F5") agir("lecture");
  else if (ev.key === "Escape") { $("#recherche").value = ""; chercher(); }
  else fait = false;
  if (fait) ev.preventDefault();
});
if (!APP) window.addEventListener("beforeunload", (ev) => { if (J.m && J.etat !== "fin") { ev.preventDefault(); ev.returnValue = ""; } });

S = etatInitial();
majMobile();
chercher(); maj();
afficherMenu();
