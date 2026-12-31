"""Word matching for menu and FAQ searches. frontend/src/demo/text-match.ts mirrors it."""
import re
import unicodedata
from typing import List

STOPWORDS = set(
    "a about an and any anything are at can could d did do does for from get give got have hello hey hi how i in is "
    "it kind kinds ll let list m many me menu much of on or order please re s some something sort t tell that the "
    "there thing things to today type types ve want we what whats which will with would you your yours".split()
)


def singular(word: str) -> str:
    if len(word) > 4 and word.endswith("ies"):
        return word[:-3] + "y"
    if len(word) > 4 and word.endswith(("ches", "shes", "sses", "xes")):
        return word[:-2]
    if len(word) > 3 and word.endswith("s") and not word.endswith("ss"):
        return word[:-1]
    return word


def words(text: str) -> List[str]:
    plain = unicodedata.normalize("NFKD", text or "")
    plain = "".join(c for c in plain if not unicodedata.combining(c)).lower().replace("'", " ").replace("\u2019", " ")
    return re.findall(r"[a-z0-9]+", plain)


def key_words(text: str) -> List[str]:
    """The words worth searching for, in the singular."""
    return [singular(w) for w in words(text) if w not in STOPWORDS]


def word_matches(query_word: str, word: str) -> bool:
    """The start of a word is enough, and so is a longer form of it: "marg" and "margherita", "delivery" and "deliver"."""
    if query_word == word:
        return True
    if min(len(query_word), len(word)) < 4:
        return False
    return word.startswith(query_word) or (query_word.startswith(word) and len(query_word) - len(word) <= 3)
