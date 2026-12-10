// quran-registry tajweed engine (Hafs 'an 'Asim, continuous recitation / wasl).
//
// Our own rule formulas, written for the King Fahd Complex (KFGQPC) Uthmani Hafs encoding used by the
// `ara-quranuthmanihaf` edition. That orthography already encodes many tajweed decisions, which the rules
// below read directly:
//   U+06E1 \u06E1  pronounced sukun             U+0652 \u0652  letter always silent
//   U+06E0 \u06E0  silent in wasl (alif)        U+0653 \u0653  madd far'i (longer than 2 harakat)
//   U+064B-D  tanwin pronounced clearly (izhar)
//   U+08F0-2  tanwin merged/hidden into the next letter (idgham / ikhfa)
//   U+06E2 \u06E2 / U+06ED \u06ED  small meem: iqlab   a nun or meem with no mark at all: not pronounced with sukun
//
// annotate(text) returns [{ rule, start, end }]; start/end are code-point offsets into `text`
// (end exclusive). All characters involved are in the BMP, so they equal JS string indices.

const BASE_RE = /[ء-يٱـ]/;
const FATHA = "\u064E", DAMMA = "\u064F", KASRA = "\u0650";
const TANWIN_IZHAR = "\u064B\u064C\u064D";
const TANWIN_MERGE = "\u08F0\u08F1\u08F2";
const SUKUN = "\u06E1", SILENT = "\u0652", SILENT_WASL = "\u06E0";
const SHADDA = "\u0651", MADDAH = "\u0653", DAGGER = "\u0670";
const HAMZA_ABOVE = "\u0654", HAMZA_BELOW = "\u0655";
const SMALL_MEEM = "\u06E2\u06ED", SMALL_WAW = "\u06E5", SMALL_YEH = "\u06E6", SMALL_HIGH_YEH = "\u06E7";
const SMALL_HIGH_NOON = "\u06E8";
const VOWELS = FATHA + DAMMA + KASRA + TANWIN_IZHAR + TANWIN_MERGE;

const IKHFA_LETTERS = "تثجدذزسشصضطظفقك";
const QALQALAH_LETTERS = "قطبجد";
const MUTAJANISAYN = new Set(["تط", "طت", "دت", "تد", "ثذ", "ذظ", "بم"]);
const MUTAQARIBAYN = new Set(["لر", "قك"]);

export const RULES = [
  "hamzat_wasl", "lam_shamsiyyah", "silent",
  "ghunnah", "idgham_ghunnah", "idgham_no_ghunnah", "iqlab", "ikhfa",
  "ikhfa_shafawi", "idgham_shafawi", "idgham_mutajanisayn", "idgham_mutaqaribayn",
  "qalqalah", "madd_2", "madd_246", "madd_muttasil", "madd_munfasil", "madd_6",
];

/** True if text[i..] is a lone alif / alif maqsura token (only non-letter marks may follow it). */
export function isSeatToken(text, i) {
  if (text[i] !== "ا" && text[i] !== "ى") return false;
  for (let j = i + 1; j < text.length && text[j] !== " "; j++) if (BASE_RE.test(text[j])) return false;
  return true;
}

/** Split an ayah into letters: a base character plus the marks that follow it. */
export function parseLetters(text) {
  const letters = [];
  let word = 0, cur = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === " ") {
      // The source text puts a space between an open tanwin and its alif / alif maqsura seat
      // ("ه\u064Fد\u08F0 ى", "م\u064Eر\u064Eض\u08F0 ا"); keep that seat in the same word.
      const prevL = letters[letters.length - 1];
      if (prevL && has(prevL, TANWIN_MERGE + TANWIN_IZHAR) && isSeatToken(text, i + 1)) { cur = null; continue; }
      if (cur) cur = null;
      if (letters.length && letters[letters.length - 1].word === word) word++;
      continue;
    }
    if (BASE_RE.test(ch)) {
      cur = { ch, start: i, end: i + 1, marks: "", markPos: {}, word };
      letters.push(cur);
    } else if (cur) {
      if (!(ch in cur.markPos)) cur.markPos[ch] = i;
      cur.marks += ch;
      cur.end = i + 1;
    }
    // Marks with no letter before them (\u06DE and the like) are not letters.
  }
  letters.forEach((l, k) => {
    l.index = k;
    l.firstInWord = k === 0 || letters[k - 1].word !== l.word;
    l.lastInWord = k === letters.length - 1 || letters[k + 1].word !== l.word;
  });
  return letters;
}

const has = (l, set) => !!l && [...set].some((c) => l.marks.includes(c));
const isHamza = (l) => !!l && (l.ch === "ء" || has(l, HAMZA_ABOVE + HAMZA_BELOW));
const hasVowel = (l) => has(l, VOWELS);
const isBare = (l) => !hasVowel(l) && !has(l, SUKUN + SHADDA + SILENT + SILENT_WASL);

/** A letter that makes no sound when reading on (wasl). */
function isSilent(l, letters) {
  if (has(l, SILENT + SILENT_WASL)) return true;
  if (l.ch === "ٱ" && l.index > 0) return true;
  const prev = letters[l.index - 1];
  // Alif / alif maqsura that only carries a preceding fathatan.
  if ((l.ch === "ا" || l.ch === "ى") && isBare(l) && !has(l, DAGGER) && prev && prev.word === l.word &&
      (has(prev, "\u064B\u08F0") || (has(prev, SMALL_MEEM) && has(prev, FATHA)))) return true;
  return false;
}

/** Next letter that is actually pronounced, skipping silent letters (and tatweel). */
function nextSpoken(letters, k) {
  for (let j = k + 1; j < letters.length; j++) {
    const l = letters[j];
    if (l.ch === "ـ" && !l.marks) continue;
    if (!isSilent(l, letters)) return l;
  }
  return null;
}

/** Is this letter a madd (long vowel) letter in the reading? */
function isMaddLetter(l, letters) {
  const prev = letters[l.index - 1];
  if (!prev || prev.word !== l.word || !isBare(l)) return false;
  if (l.ch === "ا") return has(prev, FATHA);
  if (l.ch === "و") return has(prev, DAMMA);
  if (l.ch === "ي") return has(prev, KASRA);
  if (l.ch === "ى") return has(prev, KASRA + FATHA);
  return false;
}
const isLeen = (l, letters) => {
  const prev = letters[l.index - 1];
  return (l.ch === "و" || l.ch === "ي") && has(l, SUKUN) && !!prev && prev.word === l.word && has(prev, FATHA);
};

/** Previous letter that is actually pronounced. */
function prevSpoken(letters, k) {
  for (let j = k - 1; j >= 0; j--) {
    const l = letters[j];
    if (l.ch === "ـ" && !l.marks) continue;
    if (!isSilent(l, letters)) return l;
  }
  return null;
}

/** Noon sakinah / tanwin / meem sakinah that merges into the next letter (its target gets no extra ghunnah). */
const mergesForward = (p) => !!p && ((p.ch === "ن" || p.ch === "م") && isBare(p) || has(p, TANWIN_MERGE));

/** Is this ل the lam of the article "al" (after ٱ, or after the prefix ل\u0650 where the alif is dropped)? */
function isArticleLam(l, letters) {
  const prev = letters[l.index - 1];
  if (l.ch !== "ل" || !isBare(l) || !prev || prev.word !== l.word) return false;
  return prev.ch === "ٱ" || (prev.ch === "ل" && has(prev, KASRA + FATHA)) || (prev.ch === "ا" && has(prev, MADDAH));
}
/** "Allah" / "Allahumma": a lam with shaddah followed by ha. */
const isAllahLam = (l, letters) => l?.ch === "ل" && has(l, SHADDA) && letters[l.index + 1]?.ch === "ه";

export function annotate(text) {
  const letters = parseLetters(text);
  const out = [];
  const add = (rule, start, end) => out.push({ rule, start, end });
  const last = letters[letters.length - 1];

  for (const l of letters) {
    const next = letters[l.index + 1];
    const spoken = nextSpoken(letters, l.index);
    const crossWord = !!spoken && spoken.word !== l.word;
    const vowelSeat = "اويى".includes(l.ch);

    // Hamzat al-wasl: written but dropped when reading on from the previous word.
    if (l.ch === "ٱ" && l.index > 0) add("hamzat_wasl", l.start, l.start + 1);

    // Lam shamsiyyah: the article's lam assimilated into the following sun letter (written with shaddah).
    const articleLam = isArticleLam(l, letters);
    if (articleLam && next && next.word === l.word && has(next, SHADDA) && !isAllahLam(next, letters)) {
      add("lam_shamsiyyah", l.start, l.end);
    }

    // Silent letters: always silent (\u0652), silent when reading on (\u06E0 on alif),
    // and the waw that only seats a dagger alif (ٱلص\u064E\u0651ل\u064Eو\u0670ة\u0650).
    if (has(l, SILENT) || (has(l, SILENT_WASL) && l.ch === "ا") || (l.ch === "و" && has(l, DAGGER) && !hasVowel(l))) {
      add("silent", l.start, l.end);
    }

    // Ghunnah: noon / meem with shaddah, unless it is the target of an idgham already marked.
    if ((l.ch === "ن" || l.ch === "م") && has(l, SHADDA) && !mergesForward(prevSpoken(letters, l.index))) {
      add("ghunnah", l.start, l.end);
    }

    // Iqlab: noon sakinah or tanwin before ba, written with a small meem (\u06E2 \u06ED). The text writes
    // tanwin + small meem either as a tanwin mark or as a plain vowel mark followed by the meem.
    if (has(l, SMALL_MEEM) && spoken?.ch === "ب") {
      const vowel = [...l.marks].find((c) => (VOWELS).includes(c));
      const pos = l.ch === "ن" && !vowel ? l.start : vowel ? l.markPos[vowel] : l.markPos["\u06E2"] ?? l.markPos["\u06ED"];
      add("iqlab", pos, spoken.start + 1);
    } else if (spoken && l !== last && ((l.ch === "ن" && isBare(l) && !has(l, MADDAH)) || has(l, TANWIN_MERGE))) {
      // (A muqatta'ah noon with maddah, نٓ وَٱلۡقَلَمِ, is read with izhar in Hafs.)
      // Noon sakinah / tanwin that the text marks as not pronounced clearly.
      const tanwin = TANWIN_MERGE.split("").find((c) => l.marks.includes(c));
      const pos = tanwin ? l.markPos[tanwin] : l.start;
      const x = spoken.ch;
      if ("يونم".includes(x) && (crossWord || "نم".includes(x))) add("idgham_ghunnah", pos, spoken.end);
      else if ("لر".includes(x)) add("idgham_no_ghunnah", pos, spoken.end);
      else if (IKHFA_LETTERS.includes(x)) add("ikhfa", pos, spoken.end);
    }
    // The single small-high-noon form (21:88 ن\u064Fـ\u06E8ج\u0650ي): ikhfa.
    if (has(l, SMALL_HIGH_NOON) && spoken) add("ikhfa", l.markPos[SMALL_HIGH_NOON], spoken.end);

    // Meem sakinah: written without sukun before ba (ikhfa shafawi) and meem (idgham shafawi).
    if (l.ch === "م" && isBare(l) && spoken && l !== last) {
      if (spoken.ch === "ب") add("ikhfa_shafawi", l.start, spoken.end);
      else if (spoken.ch === "م" && has(spoken, SHADDA)) add("idgham_shafawi", l.start, spoken.end);
    }

    // Idgham of related letters: an unmarked first letter merged into a shaddah second letter.
    if (isBare(l) && !articleLam && spoken && has(spoken, SHADDA)) {
      const pair = l.ch + spoken.ch;
      if (MUTAJANISAYN.has(pair)) add("idgham_mutajanisayn", l.start, l.end);
      else if (MUTAQARIBAYN.has(pair)) add("idgham_mutaqaribayn", l.start, l.end);
    }

    // Qalqalah: qaf, ta, ba, jim, dal with sukun, or ending the ayah (stopping makes it sakin).
    // A muqatta'ah letter with maddah (قٓ) is read as its name, so it gets no qalqalah.
    if (QALQALAH_LETTERS.includes(l.ch) && (has(l, SUKUN) || (l === last && !has(l, MADDAH)))) add("qalqalah", l.start, l.end);

    // Madd far'i: the madd carries a maddah (\u0653). The madd sound is the letter itself (ا و ي ى),
    // or a small letter on it: dagger alif \u0670, small waw \u06E5 / yeh \u06E6 (silah kubra).
    if (has(l, MADDAH)) {
      // Hamzated alif with maddah (ءا, e.g. ٱل\u06E1أ\u0653خ\u0650ر\u064Eة): madd badal, not marked.
      if (l.ch === "ا" && has(l, HAMZA_ABOVE)) continue;
      const small = [DAGGER, SMALL_WAW, SMALL_YEH].find((c) => c in l.markPos);
      const isMadd = (vowelSeat && !has(l, VOWELS.replace(TANWIN_MERGE, ""))) || !!small;
      const startPos = vowelSeat ? l.start : small ? l.markPos[small] : l.start;
      const after = nextSpoken(letters, l.index);
      const sameWord = !!after && after.word === l.word;
      // Ya / ha at the start of ي\u064E\u0670\u0653أ\u064Eي\u064F\u0651ه\u064Eا, ه\u064E\u0670\u0653أ\u064Eنت\u064Fم\u06E1, ه\u064E\u0670\u0653ؤ\u064Fل\u064Eآء\u0650: a separate particle, so munfasil.
      const particle = small === DAGGER && l.firstInWord && (l.ch === "ي" || l.ch === "ه");
      let rule;
      if (!isMadd) rule = "madd_6"; // huruf muqatta'ah, e.g. ال\u0653م\u0653
      else if (particle && after && isHamza(after)) rule = "madd_munfasil";
      else if (sameWord && isHamza(after)) rule = "madd_muttasil";
      else if (sameWord && (has(after, SHADDA) || has(after, SUKUN))) rule = "madd_6";
      else if (after && !sameWord && isHamza(after)) rule = "madd_munfasil";
      else if (letters.some((m) => m.index > l.index && m.word === l.word && isHamza(m))) rule = "madd_muttasil";
      // Maddah at the very end of the ayah: the next ayah starts with hamza, so munfasil when read on.
      else if (!after) rule = "madd_munfasil";
      else rule = "madd_6";
      add(rule, startPos, l.end);
      continue;
    }

    // Madd 'arid lissukun / leen: the madd letter right before the ayah's final letter (stopping there).
    if (last && l !== last && l.word === last.word && nextSpoken(letters, l.index) === last &&
        (isMaddLetter(l, letters) || isLeen(l, letters) || has(l, DAGGER + SMALL_YEH + SMALL_WAW))) {
      const small = !vowelSeat && [DAGGER, SMALL_YEH, SMALL_WAW].find((c) => c in l.markPos);
      add("madd_246", small ? l.markPos[small] : l.start, small ? l.markPos[small] + 1 : l.end);
      continue;
    }

    // Madd tabi'i written with a small letter: dagger alif, small waw / yeh (silah sughra).
    // A dagger alif on alif maqsura (ع\u064Eل\u064Eى\u0670) is the ordinary written madd and is not marked.
    // A small letter followed by its own vowel (ءَاتَىٰنِۦَ) or a hamza mark (فَٱدَّٰرَٰٔتُمۡ) is a consonant or
    // a seat, not a madd; so is a small high yeh on a voweled carrier before a voweled ya (يُحۡـِۧيَ).
    // Silah (small waw / yeh) is not read when stopping at the ayah's end.
    for (const c of DAGGER + SMALL_WAW + SMALL_YEH + SMALL_HIGH_YEH) {
      if (!(c in l.markPos)) continue;
      const before = [...l.marks.slice(0, l.marks.indexOf(c))];
      const after = [...l.marks.slice(l.marks.indexOf(c) + 1)];
      const nextL = letters[l.index + 1];
      if (c === DAGGER && l.ch === "ى" && l.lastInWord) continue;
      // A dagger before a hamza mark is only a hamza seat, unless the hamza sits on a tatweel (ٱلۡـَٰٔنَ).
      if (after.some((m) => VOWELS.includes(m))) continue;
      if (l.ch !== "ـ" && after.some((m) => (HAMZA_ABOVE + HAMZA_BELOW).includes(m))) continue;
      if (c === SMALL_HIGH_YEH && before.some((m) => VOWELS.includes(m)) && nextL?.ch === "ي" && hasVowel(nextL)) continue;
      if ((c === SMALL_WAW || c === SMALL_YEH) && l === last) continue;
      add("madd_2", l.markPos[c], l.markPos[c] + 1);
    }
  }
  return out.sort((a, b) => a.start - b.start || a.rule.localeCompare(b.rule));
}
