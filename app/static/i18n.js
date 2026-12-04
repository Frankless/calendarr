/* Langue de l'interface.
   Le serveur envoie la page avec <html lang="fr|en"> et, en anglais, le dictionnaire
   français → anglais (en.json) dans window.CALENDARR_EN. Le code de l'app reste écrit
   en français : ce fichier traduit ce qui s'affiche, y compris les messages du serveur.
   - Une clé avec {nom} est un modèle : « Vous en êtes à {code} » reconnaît « Vous en êtes à S02E14 »
     (s'il contient au moins 6 lettres fixes ; sinon il ne sert qu'avec t("…", { … })).
   - Ce qui est marqué translate="no" (titres de films, noms) n'est jamais traduit. */
const LANG = document.documentElement.lang === "en" ? "en" : "fr";

const I18N = (() => {
  const en = window.CALENDARR_EN || {};
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // un modèle trop court (« {day} à {time} ») reconnaîtrait n'importe quel titre : il ne sert qu'avec t(…, {…})
  const patterns = Object.keys(en).filter((k) => k.includes("{") && k.replace(/\{\w+\}/g, "").replace(/[^\p{L}]/gu, "").length >= 6)
    .sort((a, b) => b.length - a.length)
    .map((k) => ({
      rx: new RegExp("^" + k.split(/\{\w+\}/).map(esc).join("(.+?)") + "$", "s"),
      names: [...k.matchAll(/\{(\w+)\}/g)].map((m) => m[1]),
      target: en[k],
    }));
  return { en, patterns };
})();

/* Traduit un texte déjà composé : en entier, sinon morceau par morceau autour de « · »,
   sinon sans la ponctuation du début et de la fin (« · Le cœur »). */
function translate(text) {
  if (LANG !== "en" || !text) return text;
  if (Object.prototype.hasOwnProperty.call(I18N.en, text)) return I18N.en[text];
  for (const p of I18N.patterns) {
    const m = p.rx.exec(text);
    if (m) return p.target.replace(/\{(\w+)\}/g, (_, n) => translate(m[1 + p.names.indexOf(n)] ?? ""));
  }
  if (text.includes(" · ")) return text.split(" · ").map(translate).join(" · ");
  const m = /^([^\p{L}]+)(.*?)([^\p{L}]*)$/u.exec(text) || /^()(.*?)([^\p{L}]+)$/u.exec(text);
  if (m && m[2] && m[2] !== text) { const out = translate(m[2]); if (out !== m[2]) return m[1] + out + m[3]; }
  return text;
}

/* t("Texte") ou t("Reste {n} min", { n: 5 }) */
function t(text, vars) {
  if (LANG === "en") text = vars ? (I18N.en[text] ?? text) : translate(text);
  return vars ? text.replace(/\{(\w+)\}/g, (m, n) => (n in vars ? vars[n] : m)) : text;
}

/* Traduction de la page, puis de tout ce qui s'y ajoute */
const I18N_ATTRS = ["placeholder", "aria-label", "title", "alt"];
function i18nNode(node) {
  if (node.nodeType === 3) {
    const raw = node.data, s = raw.trim();
    if (!s || !/\p{L}/u.test(s) || node.parentElement?.closest("[translate=no], script, style")) return;
    const out = translate(s);
    if (out !== s) node.data = raw.replace(s, out);
  } else if (node.nodeType === 1) {
    if (node.closest("[translate=no], script, style")) return;
    for (const a of I18N_ATTRS) {
      const v = node.getAttribute(a);
      if (v) { const out = translate(v); if (out !== v) node.setAttribute(a, out); }
    }
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: (n) => (n.nodeType === 1 && n.getAttribute("translate") === "no" ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    let n;
    while ((n = walker.nextNode())) {
      if (n.nodeType === 3) i18nNode(n);
      else for (const a of I18N_ATTRS) {
        const v = n.getAttribute(a);
        if (v) { const out = translate(v); if (out !== v) n.setAttribute(a, out); }
      }
    }
  }
}
if (LANG === "en") {
  i18nNode(document.documentElement);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "childList") m.addedNodes.forEach(i18nNode);
      else if (m.type === "characterData") i18nNode(m.target);
      else if (m.type === "attributes") {
        const v = m.target.getAttribute(m.attributeName);
        const out = v && !m.target.closest("[translate=no]") ? translate(v) : v;
        if (out !== v) m.target.setAttribute(m.attributeName, out);
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: I18N_ATTRS });
}
