"""Langue de Calendarr : français (par défaut) ou anglais.

L'interface traduit elle-même ce qu'elle affiche (app/static/i18n.js). Ici, seulement
ce qui sort de Calendarr sans passer par l'interface : le flux iCal et le nom de la
collection Jellyfin, plus le choix de la langue au premier lancement."""

from __future__ import annotations

import json
import re
from pathlib import Path

from . import auth, settings

LANGS = ("fr", "en")

MONTHS = {
    "fr": ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
           "septembre", "octobre", "novembre", "décembre"],
    "en": ["January", "February", "March", "April", "May", "June", "July", "August",
           "September", "October", "November", "December"],
}

EN_FILE = Path(__file__).parent / "static" / "en.json"
_cache: dict = {}


def _dictionary() -> tuple[dict, list]:
    """Le dictionnaire français → anglais, partagé avec l'interface. Les clés avec
    {nom} sont des modèles : « Vous en êtes à {code} » reconnaît « Vous en êtes à S02E14 »."""
    stamp = EN_FILE.stat().st_mtime
    if _cache.get("stamp") != stamp:
        en = json.loads(EN_FILE.read_text("utf-8"))
        patterns = []
        # un modèle trop court (« {day} à {time} ») reconnaîtrait n'importe quel titre
        usable = (k for k in en if "{" in k and len(re.sub(r"[\W\d_]", "", re.sub(r"\{\w+\}", "", k))) >= 6)
        for key in sorted(usable, key=len, reverse=True):
            names = re.findall(r"\{(\w+)\}", key)
            rx = "(.+?)".join(re.escape(part) for part in re.split(r"\{\w+\}", key))
            patterns.append((re.compile("^" + rx + "$", re.S), names, en[key]))
        _cache.update(stamp=stamp, en=en, patterns=patterns)
    return _cache["en"], _cache["patterns"]


def from_header(accept_language: str | None) -> str:
    """« fr-BE,fr;q=0.9,en;q=0.8 » → fr. Toute autre langue que le français → anglais."""
    first = (accept_language or "").split(",")[0].strip().lower()
    if not first:
        return "fr"
    return "fr" if first.startswith("fr") else "en"


def current(accept_language: str | None = None) -> str:
    """La langue choisie dans Réglages. Tant qu'aucun compte n'existe, celle du navigateur.
    Les installations d'avant ce réglage restent en français."""
    chosen = settings.load().get("language")
    if chosen in LANGS:
        return chosen
    if accept_language is not None and not auth.has_users():
        return from_header(accept_language)
    return "fr"


def translate(text: str) -> str:
    """Traduit un texte déjà composé (exact, ou par modèle ; les morceaux aussi)."""
    en, patterns = _dictionary()
    if text in en:
        return en[text]
    for rx, names, target in patterns:
        m = rx.match(text)
        if m:
            parts = {n: translate(v) for n, v in zip(names, m.groups())}
            return target.format(**parts)
    if " · " in text:
        return " · ".join(translate(part) for part in text.split(" · "))
    return text


def t(text: str, lang: str | None = None, **values) -> str:
    """t("Semaine du {day} {month}", day=23, month=...) : traduit le modèle, puis le remplit."""
    lang = lang or current()
    if lang == "en":
        en, _ = _dictionary()
        text = en.get(text, text) if values else translate(text)
    return text.format(**values) if values else text
