/**
 * Browser-only, caption-grounded draft slicer. No model calls or course tables.
 * All public cue times are absolute seconds, including in the reviewable cuts.
 */
(function (global) {
  "use strict";

  const seconds = n => Math.round(n * 1000) / 1000;

  function formatTime(value) {
    const s = Number.isFinite(Number(value)) ? Math.max(0, Math.round(Number(value))) : 0;
    const fields = [Math.floor(s / 60) % 60, s % 60];
    if (s >= 3600) fields.unshift(Math.floor(s / 3600));
    return fields.map(x => String(x).padStart(2, "0")).join(":");
  }

  function parseTimestamp(value) {
    const m = /^(?:(\d{1,6}):)?(\d{1,2}):([0-5]\d)(?:[.,](\d{1,3}))?$/.exec(value);
    if (!m || +m[2] > 59) return NaN;
    return Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number("0." + (m[4] || 0));
  }

  function cleanCue(raw) {
    const entities = { amp: "&", lt: "<", gt: ">", nbsp: " ", quot: '"', apos: "'", "#39": "'" };
    return raw
      .replace(/<\/?(?:[biu]|c|v|lang|ruby|rt|font)(?:[.\s][^<>]*)?>|<(?:\d+:)?\d{2}:\d{2}\.\d{3}>/gi, "")
      .replace(/&(amp|lt|gt|nbsp|quot|apos|#39);/g, (_, key) => entities[key])
      .replace(/\s+/g, " ").trim();
  }

  // Panopto/YouTube transcript panels can show starts only. Keep this
  // separate from SRT/VTT to avoid treating malformed ranges as valid data.
  function parseStarts(lines) {
    const byStart = new Map();
    let parts;
    for (const line of lines) {
      if (!line) continue;
      const m = /^(?:\[(\d{1,5}(?::\d{2}){1,2}(?:[.,]\d{1,3})?)\]|(\d{1,5}(?::\d{2}){1,2}(?:[.,]\d{1,3})?))(?=\s|$)\s*(?:[-–—]\s+)?(.*)$/.exec(line);
      if (!m) {
        if (parts) parts.add(line);
        continue;
      }
      const value = m[1] || m[2];
      const pair = /^(\d+):([0-5]\d(?:[.,]\d{1,3})?)$/.exec(value);
      const start = pair ? Number(pair[1]) * 60 + Number(pair[2].replace(",", ".")) : parseTimestamp(value);
      if (!(start >= 0 && start < 1e8 - 12)) { parts = null; continue; }
      if (!byStart.has(start)) byStart.set(start, new Set());
      parts = byStart.get(start);
      if (m[3]) parts.add(m[3]);
    }
    if (byStart.size < 2) return [];
    const starts = [...byStart.keys()].sort((a, b) => a - b);
    const cues = [];
    starts.forEach((start, i) => {
      const text = cleanCue([...byStart.get(start)].join(" "));
      if (!text) return;
      const next = starts[i + 1];
      if (next !== undefined) cues.push({ start, end: next, text });
      else {
        // No final timestamp. Estimate from reading time; expose that fact
        // to the reviewer, who can verify the endpoint against the recording.
        const estimated = Math.min(12, Math.max(2, Math.ceil(text.split(/\s+/).length / 2.5)));
        cues.push({ start, end: seconds(start + estimated), text, estimatedEnd: true });
      }
    });
    return cues;
  }

  function parseTranscript(rawText) {
    if (typeof rawText !== "string") return [];
    const lines = rawText.replace(/^\uFEFF/, "").split(/\r\n?|\n|[\u2028\u2029]/).map(t => t.trim());
    if (!rawText.includes("-->") && !/^WEBVTT\b/i.test(lines[0])) return parseStarts(lines);
    const cues = [];
    const seen = new Set();
    const timedLine = /^\d+:[\d:.,]*\s*-->/;
    for (let i = 0; i < lines.length;) {
      const line = lines[i++];
      if (/^(?:NOTE|STYLE|REGION)(?:\s|$)/.test(line)) {
        while (lines[i]) i++;
        continue;
      }
      const stamp = /^(\S+?)\s*-->\s*(\S+)(?:\s+.*)?$/.exec(line);
      if (!stamp) continue;
      const start = parseTimestamp(stamp[1]), end = parseTimestamp(stamp[2]);
      if (!(end > start && end < 1e8)) continue;
      const body = [];
      // Some exporters omit the blank line or the numeric identifier.
      while (lines[i] && !timedLine.test(lines[i])) {
        if (/^\d+$/.test(lines[i]) && timedLine.test(lines[i + 1]) && body.length) break;
        body.push(lines[i++]);
      }
      const text = cleanCue(body.join(" "));
      if (!text) continue;
      const key = start + "/" + end + "/" + text;
      if (seen.has(key)) continue;
      seen.add(key);
      cues.push({ start, end, text });
    }
    return cues.sort((a, b) => a.start - b.start || a.end - b.end);
  }

  // Match *actions* and reminders. Mentions of a microphone, test or deadline
  // by themselves are common teaching material in many disciplines.
  const classroom = [
    /\b(?:can (?:you|everyone|anyone) (?:hear me|see (?:my|the) (?:slides|screen)))\b/i,
    /\b(?:(?:is|are) (?:the |my )?(?:microphone|mic|projector|slides|speakers|screen|audio|sound) (?:on|working|visible|audible))\b/i,
    /\b(?:(?:let me|can (?:you|somebody|someone)|please) (?:just )?(?:close|open|shut) (?:that |the )?(?:window|door))\b/i,
    /\b(?:(?:fix|check|adjust|unmute) (?:my|the|your) (?:microphone|mic|audio|projector))\b/i,
    /\b(?:(?:my|the) (?:microphone|projector|slides|audio|screen) (?:isn.t|is not|has stopped) working)\b/i
  ];
  const logistics = [
    /\b(?:sign[- ]in code|attendance (?:code|register|sheet)|(?:mark|take|record) (?:your |the )?attendance)\b/i,
    /\b(?:(?:homework|assignment|essay|coursework|report|lab work|submission)s? (?:is |are |will be )?due)\b/i,
    /\b(?:(?:submit|hand in) (?:your|the) (?:homework|assignment|essay|coursework|report))\b/i,
    /\b(?:(?:your|the submission|the coursework) deadline|(?:my|our|during) office hours)\b/i,
    /\b(?:office hours (?:are|on|will be))\b/i,
    /\b(?:(?:please |just )?(?:remember|don.t forget|reminder) (?:to )?(?:(?:our |your |the )?(?:assignments?|quiz|exam|lectures?|tests?|seminar)\b|hand in|submit))\b/i,
    /\b(?:class tests?|home tests?|practice tests?|exam style questions|problem classes)\b/i,
    /\b(?:problem class (?:[a-z0-9]+)|module overview|(?:first of |have )?\d+ (?:lectures|teaching sessions))\b/i,
    /\b(?:(?:lecture|class|module|exam|packed) schedule|schedule for (?:the|this) (?:class|module|course))\b/i,
    /\b(?:(?:made |now )?available (?:to you |online )?on (?:canvas|monday|tuesday|wednesday|thursday|friday))\b/i,
    /\b(?:live sessions? at|introductory session|(?:even|odd) weeks|(?:the|this) test will (?:only |be available))\b/i,
    /\b(?:(?:revision|study) session|logged in and (?:you.re |you are )?online)\b/i,
    /\b(?:(?:this is |that.s )?the end of (?:today.s|this) (?:lecture|class|session))\b/i,
    /\b(?:look forward to seeing you (?:on|next))\b/i
  ];
  const scheduleContext = /\b(?:week[s]? (?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)|next week|every week|in week|lectures?|this module|the module|problem sheets?|revision|tests?|exam|deadlines?|schedule|the class|canvas|assignment|(?:next|this|on) (?:monday|tuesday|wednesday|thursday|friday)|pre[- ]recorded|^before we start)\b/i;
  const shortAside = /^(?:(?:right|and|okay|ok|so),? )?(?:thank you|thanks|ok(?:ay)?|right|good (?:morning|afternoon|evening)|welcome (?:back|everyone)|can you hear me now|sorry about that|that.s better|let.s start|let.s get started|\[music\])[.!?, ]*$/i;
  const recap = /\b(?:what have we (?:learned|learnt|covered)|to recap (?:today|this|the)|to sum up (?:today|this|the)|in summary (?:today|we.ve|we have))\b/i;
  const returnTo = /\b(?:going|getting|coming|let.s (?:go|come|get)) back to\b|\b(?:returning|let.s return) to\b/i;
  const transition = /\b(?:(?:the |our )?(?:next|another|last|final|second|third) (?:distinction|question|classification|point|category|example|factor|concept|topic|part|approach|case|type|thing|we make)|(?:moving|move) on to|let.s (?:turn|move on) to|(?:we.ll|we will|to) (?:start|begin) with|what do we mean by|now (?:if (?:you|we)|let.s (?:look|talk|consider)|we (?:turn|move)|consider|for (?:a|an|the))|first (?:the|of all)|our next)\b/i;

  function classify(cues) {
    const kinds = cues.map(({ text }) => {
      if (transition.test(text) || returnTo.test(text)) return "";
      return classroom.some(re => re.test(text)) ? "av_fault" : logistics.some(re => re.test(text)) ? "logistics" : "";
    });
    // Bridge incomplete sentences within a short run of *corroborated*
    // announcements. Never extend a single match to a whole paragraph.
    let anchor = -1;
    for (let i = 0; i < cues.length; i++) {
      if (!kinds[i]) continue;
      if (anchor >= 0 && kinds[anchor] === kinds[i] && cues[i].start - cues[anchor].end <= 60) {
        const mid = cues.slice(anchor + 1, i);
        const supportive = mid.filter(c => scheduleContext.test(c.text) || shortAside.test(c.text)).length;
        if (supportive >= Math.ceil(mid.length * 0.5) &&
            !mid.some((c, j) => transition.test(c.text) || returnTo.test(c.text) || c.start - cues[anchor + j].end > 12)) {
          kinds.fill(kinds[i], anchor + 1, i);
        }
      }
      anchor = i;
    }
    for (let i = 0; i < cues.length; i++) {
      if (!kinds[i] && shortAside.test(cues[i].text)) {
        if (kinds[i - 1] && cues[i].start - cues[i - 1].end < 4) kinds[i] = kinds[i - 1];
        else if (kinds[i + 1] && cues[i + 1].start - cues[i].end < 4) kinds[i] = kinds[i + 1];
      }
      // A concluding recap is shown separately for review if immediately
      // followed by a closing notice. Do not remove an unconfirmed recap.
      if (!kinds[i] && recap.test(cues[i].text)) {
        let j = i + 1;
        while (j < cues.length && !kinds[j] && cues[j].start - cues[i].start <= 55 && !transition.test(cues[j].text)) j++;
        if (kinds[j] === "logistics" && cues.at(-1).end - cues[i].start <= 180) kinds.fill("recap", i, j);
      }
    }
    // A single source interval can contain concurrent speakers. If any of
    // them might be teaching, do not cut their shared interval.
    for (let i = 0; i < cues.length;) {
      let j = i + 1, end = cues[i].end;
      while (j < cues.length && cues[j].start < end) end = Math.max(end, cues[j++].end);
      if (j > i + 1) {
        const group = kinds.slice(i, j);
        kinds.fill(group.includes("") ? "" : kinds[i], i, j);
      }
      i = j;
    }
    return kinds;
  }

  // Topic words are taken from the recording, with no module vocabulary.
  const stop = new Set(("a an the it its that this those these there here all to from for with of as out by and or nor but so when at in on for about over between into through up down then than also like " +
    "we you i me he she him her they them your his our us my their ours yours ourselves yourself what how why where which who everyone someone something anything everything else " +
    "is was be been am are being were has have had would could should might may must can will shall does did do let get got gets give gives take taking going go comes come want need use using used called call say said says know means mean want " +
    "really quite sure more most many much more few less only actually totally simply certain very well same true false different other both whether another first second third final last really already never always every often still sometimes " +
    "just much lot part next distinction example thing things case consider question questions talking talk look looks looking see start end today lecture lecture now one two three zero four five six seven eight nine ten again good thank thanks okay um uh right yes because way going hence thus therefore simply back made make before because every able ago find try nice enough slightly exact exactly actually new tell called use given say same define defined possible specific seems works working along easy sort kind factor test hello until helps hundred thousand million around describes happens").split(/\s+/));
  function words(text) {
    return (text.match(/[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu) || []).map(w => w.toLowerCase());
  }
  const useful = w => !!w && !stop.has(w) && ((w.length >= 3 && w.length <= 42) || /^\d{2,4}$/.test(w)) && !/['’]/.test(w);
  const terms = text => words(text).filter(useful);
  const count = (map, key) => map.set(key, (map.get(key) || 0) + 1);

  function splitTeaching(source) {
    // Bound the search even for dense word-level captions. Co-located cues
    // move together; the original timed lines are retained for playback.
    const cues = [];
    for (const [i, c] of source.entries()) {
      const prev = cues.at(-1);
      if (prev && (c.start - prev.start < 0.75 || c.end <= prev.end)) {
        prev.text += " " + c.text;
        prev.end = Math.max(c.end, prev.end);
      } else {
        cues.push({ ...c, offset: i });
      }
    }
    const n = cues.length;
    if (n < 2) return [source];
    const tokens = cues.map(c => terms(c.text));
    const score = cues.map(({ text, start }, i) => {
      if (i === 0) return 0;
      // Use lexical change and gaps as soft evidence. A transcript may
      // have neither punctuation nor any silence between its cues.
      const prev = cues[i - 1];
      const before = new Set(tokens.slice(Math.max(0, i - 6), i).flat());
      const after = new Set(tokens.slice(i, i + 6).flat());
      const shared = [...before].filter(t => after.has(t)).length;
      const contrast = 1 - shared / Math.max(1, Math.min(before.size, after.size));
      const signal = returnTo.test(text) ? 5 : transition.test(text) ? 3.3 :
        /\b(?:specifically when|we.re going to look at|there are (?:three|two)|now we can|so as an example|so just remember|we.re going to (?:talk|discuss))\b/i.test(text) ? 1.1 : 0;
      return signal + (start < prev.end ? -5 : Math.min(1.6, (start - prev.end) * 0.4)) + (/[?.!]$/.test(prev.text) ? 0.23 : 0) + contrast * 1.7;
    });
    // Dynamic programming chooses the complete set of boundaries. Unlike a
    // greedy split and a short-tail merge it cannot rejoin a removed interval.
    const best = new Float64Array(n + 1).fill(Infinity);
    const from = new Int32Array(n + 1);
    best[0] = 0;
    for (let end = 1; end <= n; end++) {
      let finish = cues[end - 1].end;
      for (let start = end - 1; start >= 0; start--) {
        finish = Math.max(finish, cues[start].end);
        const d = finish - cues[start].start;
        if (d > 320 && start < end - 1) break;
        const short = Math.max(0, 100 - d) / 45;
        const cost = best[start] + 2.56 + ((d - 200) / 125) ** 2 + 3 * short * short - score[start];
        if (cost < best[end]) {
          best[end] = cost;
          from[end] = start;
        }
      }
    }
    const ranges = [];
    for (let k = n; k > 0; k = from[k]) {
      const span = source.slice(cues[from[k]].offset, cues[k]?.offset);
      // Rolling captions can overlap for the entire lecture. At an unavoidable
      // crossing use the next cue's exact start so playback never repeats.
      if (k < n && cues[k - 1].end > cues[k].start) {
        for (const [i, cue] of span.entries()) {
          if (cue.end > cues[k].start) span[i] = { ...cue, end: cues[k].start };
        }
      }
      ranges.push(span);
    }
    return ranges.reverse();
  }

  function inferTitle(text, df, docs, ordinal) {
    // Empty separators prevent candidate noun phrases from crossing sentences.
    const all = text.split(/[.!?;,:]+\s+/).flatMap(sentence => [...words(sentence), ""]);
    const firstHit = new Map();
    const spellings = new Map();
    for (const token of text.match(/\b[A-Z][A-Z0-9-]+\b/g) || []) spellings.set(token.toLowerCase(), token);
    const titleCase = s => s.split(" ").map(w => spellings.get(w) || w[0].toUpperCase() + w.slice(1)).join(" ");
    const sentenceCase = s => s.split(" ").map(w => spellings.get(w) || w).join(" ");
    const tf = new Map(), phrases = new Map();
    const definition = /\bwhat do we mean by (an? |the )?([^.,?!;:\n]{1,64})/i.exec(text.slice(0, 145));
    if (definition) {
      const phrase = [];
      for (const w of words(definition[2])) {
        if (!useful(w) || phrase.length === 4) break;
        phrase.push(w);
      }
      if (phrase.length) {
        const noun = phrase.join(" ");
        const article = definition[1]?.toLowerCase() || "";
        return { term: article + titleCase(noun), spoken: article + sentenceCase(noun),
          title: "Defining " + article + titleCase(noun), summary: "What do we mean by " + article + sentenceCase(noun) + "?" };
      }
    }
    // Prefer a short, explicit topic sentence to a merely frequent noun.
    const heading = /^(?:the |our )?(?:first|second|third|fourth|next|last|final) (?:topic|factor|point|subject|theme|issue|case|question|problem) (?:is|was|concerns|covers) (?:the |an? )?([^.,;:!?]{3,50})[.!?]/i.exec(text);
    const topic = heading && words(heading[1]);
    if (topic && topic.length <= 5 && topic.some(useful)) {
      return { title: titleCase(topic.join(" ")), summary: "What makes “" + sentenceCase(topic.join(" ")) + "” important to the lecturer’s argument?" };
    }
    all.forEach((w, i) => {
      if (!useful(w)) return;
      count(tf, w);
      if (!firstHit.has(w)) firstHit.set(w, i);
      if (useful(all[i + 1])) {
        count(phrases, w + " " + all[i + 1]);
        if (useful(all[i + 2])) count(phrases, w + " " + all[i + 1] + " " + all[i + 2]);
      }
    });
    const weight = w => Math.sqrt(tf.get(w) || 0) * (1 + Math.log((docs + 1) / (1 + (df.get(w) || 0))));
    const ranked = [...tf.keys()].sort((a, b) => weight(b) - weight(a));
    if (!ranked.length) return {
      title: text.split(/\s+/).slice(0, 8).join(" ").slice(0, 72) || "Excerpt " + ordinal,
      summary: "How would you explain the main point of this excerpt in your own words?"
    };
    let best, high = 0;
    // Contrast or paired examples (A and B, A versus B, A X and B X).
    for (let i = 1; i < Math.min(60, all.length - 1); i++) {
      if (!["and", "versus", "vs", "or"].includes(all[i])) continue;
      let j = i + 1;
      if (["a", "an", "the"].includes(all[j])) j++;
      let left = i - 1, right = j, common = 0;
      for (let k = 2; k > 0; k--) {
        if (i > k && useful(all[i - k - 1]) && all.slice(i - k, i).every((x, p) => useful(x) && x === all[j + p + 1])) {
          left = i - k - 1;
          common = k;
          break;
        }
      }
      const a = all[left], b = all[right];
      if (!useful(a) || !useful(b) || a === b || (Math.min(tf.get(a), tf.get(b)) < 2 && !(common && ["vs", "versus"].includes(all[i])))) continue;
      const strength = (weight(a) + weight(b)) * (1 + common * 0.5) * (1 - i / 95);
      if (strength < high) continue;
      high = strength;
      const suffix = all.slice(right + 1, right + 1 + common);
      if (!suffix.length && useful(all[right + 1]) && ((tf.get(all[right + 1]) || 0) >= 3 || /^([a-z]+)s$/.test(all[right + 1]) && tf.get(all[right + 1].slice(0, -1)) > 2)) suffix.push(all[right + 1]);
      if (suffix.length && !suffix.at(-1).endsWith("s") && df.has(suffix.at(-1) + "s")) {
        suffix[suffix.length - 1] += "s";
      }
      const join = ["versus", "vs"].includes(all[i]) ? " vs " : " and ";
      const leftPhrase = [a, ...suffix].join(" "), rightPhrase = [b, ...suffix].join(" ");
      best = {
        title: titleCase(a) + join + titleCase(rightPhrase),
        summary: "How would you compare " + sentenceCase(leftPhrase) + " with " + sentenceCase(rightPhrase) + "?"
      };
    }
    if (best && high > weight(ranked[0]) * 0.82) return best;
    const candidates = [...phrases].map(([key, freq]) => {
      const parts = key.split(" ");
      const [a, b] = parts;
      const linked = /^\d+$/.test(b) && !/^\d+$/.test(a);
      const bonus = linked ? 1.6 : /^\d+$/.test(a) ? 0.35 : 1;
      const score = (freq === 1 && !linked && (/ed$/.test(a) || /ed$/.test(b)) ? 0.48 : 1) * parts.reduce((sum, word) => sum + weight(word), 0) * Math.sqrt(freq) *
        (1 + 0.65 / (1 + firstHit.get(a) / 18)) * bonus * (parts.length === 3 ? (freq > 1 ? 1 : 0.45) : 1);
      return { key, score };
    }).sort((a, b) => b.score - a.score);
    const introduction = /\b(?:explor(?:e|ed|ing)|studi(?:ed|es)|examin(?:e|ed|ing)|discuss(?:ed|ing)?|consider(?:ed|ing)?|investigat(?:e|ed|ing)) (?:the )?([\p{L}-]+ of [\p{L}-]+)\b/iu.exec(text.slice(0, 125));
    if (introduction && terms(introduction[1]).length === 2) {
      const noun = introduction[1].toLowerCase();
      return {
        title: noun.split(" ").map(w => w === "of" ? w : titleCase(w)).join(" "),
        summary: "What does the lecturer highlight about the " + noun + "?"
      };
    }
    const main = candidates.length && candidates[0].score > weight(ranked[0]) * 1.3 ? candidates[0].key : ranked[0];
    const extra = ranked.find(w => !main.split(" ").includes(w) && !/^\d+$/.test(w) && w.length >= 4 && !/ed$/.test(w) && weight(w) >= weight(ranked[0]) * 0.35);
    // Preserve a common modifier when the lecturer repeatedly uses two
    // related phrases, for example “average speed” and “average velocity”.
    const modifier = main.split(" ")[0];
    const paired = extra && main.includes(" ") && phrases.has(modifier + " " + extra);
    const companion = paired ? modifier + " " + extra : extra;
    const title = titleCase(main) + (extra && ((tf.get(extra) || 0) > 1 || docs > 1 && /\d/.test(main))
      ? (paired ? " and " : " · ") + titleCase(companion) : "");
    const summary = extra
      ? "How does the lecturer connect “" + sentenceCase(main) + "” with “" + sentenceCase(companion) + "”?"
      : "How would you explain “" + sentenceCase(main) + "” in your own words?";
    return { title, summary };
  }

  function quantifyExtensionNeed(text, durationSec, isGap = false) {
    const matches = re => (text.match(re) || []).length;
    const gap = isGap ? 40 : (durationSec < 75 ? 12 : 0);
    const dynamic = Math.min(30, 6 * matches(/\b(?:mov(?:es?|ing)|chang(?:es?|ing)|shift\w*|rotat\w*|reflect\w*|step by step|transition\w*|over time|evolv\w*|sequence\w*|increas\w*|decreas\w*|process\w*)\b/gi));
    const symbolic = Math.min(15, 3 * matches(/[=∑∫±√∞^]|\b(?:plus|minus|times|divided|reciprocal|square\w*|equation\w*|formula\w*|matrix|ratio|integrat\w*|derivative\w*|summation\w*)\b/gi));
    const clarity = Math.min(15, 5 * matches(/\b(?:hard to (?:see|read)|too small|not clear|zoom in|can.t see|can.t read)\b/gi));
    const score = gap + dynamic + symbolic + clarity;
    const recommendation = score >= 70 ? "ai_3b1b" : score >= 45 ? "youtube_ext" : "keep_panopto";
    const recLabel = score >= 70 ? "Consider a worked visual example" : score >= 45 ? "Consider a visual aid" : "Review the original excerpt";
    return { score, breakdown: { gap, dynamic, symbolic, clarity }, recommendation, recLabel };
  }

  // Treat a motivational opening as optional *only* when there are two
  // short definitions, an explicit "why", a video demonstration and then a
  // clear lecture agenda. An ordinary worked example stays in the lesson.
  function openingExample(run) {
    const defs = [];
    let why = -1, demo = false;
    for (let i = 0; i < run.length; i++) {
      const c = run[i];
      if (c.start - run[0].start > 540) return null;
      if (/\bwhat do we mean by\b/i.test(c.text)) {
        if (defs.length >= 2 || (!defs.length && i > 1)) return null;
        const text = run.slice(i, i + 3).map(q => q.text).join(" ");
        const label = inferTitle(text, new Map(), 1, 1);
        if (!label.term || defs[0]?.term === label.term) return null;
        defs.push({ ...label, start: c.start });
        continue;
      }
      if (defs.length !== 2) continue;
      if (why < 0) {
        const marker = /\b(?:why (?:is (?:that|this|it) important|does (?:this|that|it) matter|should we care)|what(?:.s| is) the point)\b/i.exec(c.text);
        if (!marker) continue;
        if (defs[1].start - defs[0].start < 20 || c.start - defs[1].start < 20 || c.end - run[0].start > 300) return null;
        // Keep a cue that first finishes the previous sentence.
        why = i + (words(c.text.slice(0, marker.index)).length >= 4 ? 1 : 0);
        continue;
      }
      if (c.start - run[why].start > 240) return null;
      const lookahead = c.text + " " + (run[i + 1]?.text || "");
      if (/\b(?:look at|watch|show you|play|see) (?:this |a |the )?(?:(?:short|quick|brief|little|uh|um) ){0,2}(?:video|clip|film)\b/i.test(lookahead)) demo = true;
      const agenda = /\b(?:today(?:.s (?:lecture|session|class))? (?:we(?:.ll|.re| will| are)|is about)|(?:the|our) (?:topic|focus) (?:for )?today|in (?:this|today.s) (?:lecture|class|session) we)\b/i.test(c.text);
      if (agenda && demo) {
        if (c.start - run[why].start < 60 || run.at(-1).end - c.start < 45 ||
            run.slice(0, why).some(line => line.end > run[why].start) ||
            run.slice(why, i).some(line => line.end > c.start)) return null;
        return {
          why, until: i,
          title: "Defining " + defs[0].term + " and " + defs[1].term,
          summary: "How would you define " + defs[0].spoken + " and " + defs[1].spoken + ", and how are they related?"
        };
      }
      if (transition.test(c.text) || returnTo.test(c.text)) return null;
    }
    return null;
  }

  const reasons = {
    contextual_example: "Contextual example and video demonstration",
    logistics: "Possible timetable, assessment or class reminder",
    av_fault: "Possible equipment or classroom interruption",
    recap: "Possible closing recap"
  };

  function describeRange(cues) {
    const start = cues[0].start;
    const end = cues.reduce((max, c) => Math.max(max, c.end), start);
    return {
      start, end, estimatedEnd: cues.some(c => c.estimatedEnd), durationSec: seconds(end - start),
      timeRange: formatTime(start) + " – " + formatTime(end),
      enCues: cues.map(c => [c.start, c.end, c.text])
    };
  }

  function sliceTranscript(rawText, options = {}) {
    const cues = parseTranscript(rawText);
    const kinds = classify(cues);
    const cuts = [], segments = [];
    let combined;
    function flag(run, category) {
      const text = run.map(c => c.text).join(" ");
      cuts.push({ ...describeRange(run), text, quote: text.split(/\s+/).slice(0, 20).join(" "), category, reason: reasons[category] });
    }
    for (let i = 0; i < cues.length;) {
      let j = i + 1, coveredUntil = cues[i].end;
      while (j < cues.length && kinds[j] === kinds[i] && cues[j].start - coveredUntil <= 16) {
        coveredUntil = Math.max(coveredUntil, cues[j++].end);
      }
      const run = cues.slice(i, j);
      if (kinds[i]) {
        flag(run, kinds[i]);
      } else {
        if (!segments.length) combined = openingExample(run);
        if (combined && !segments.length) {
          segments.push(run.slice(0, combined.why));
          flag(run.slice(combined.why, combined.until), "contextual_example");
          segments.push(...splitTeaching(run.slice(combined.until)));
        } else segments.push(...splitTeaching(run));
      }
      i = j;
    }

    const texts = segments.map(s => s.map(c => c.text).join(" "));
    const df = new Map();
    for (const text of texts) for (const t of new Set(terms(text))) count(df, t);
    const titles = new Map();
    const clips = segments.map((seg, i) => {
      const text = texts[i];
      const { title: rawTitle, summary } = i === 0 && combined ? combined : inferTitle(text, df, texts.length, i + 1);
      const base = rawTitle.slice(0, 90);
      count(titles, base);
      const title = base + (titles.get(base) > 1 ? " · " + titles.get(base) : "");
      const range = describeRange(seg);
      return {
        ...range, id: "auto-clip-" + (i + 1), index: i + 1, title,
        summary,
        firstWords: seg[0].text, lastWords: seg.at(-1).text,
        extension: quantifyExtensionNeed(text, range.durationSec),
        approved: false
      };
    });
    // If the lecturer explicitly returns to a named topic, relate the two
    // clips without extending either playback interval across intervening cuts.
    const lastSeen = new Map();
    for (const [i, clip] of clips.entries()) {
      const text = texts[i];
      const link = returnTo.exec(text.slice(0, 90));
      const topic = link ? terms(text.slice(link.index + link[0].length)).slice(0, 2).join(" ") : "";
      const previous = lastSeen.get(topic);
      clip.topicId = previous?.topicId || clip.id;
      const body = words(text);
      for (let j = 0; j + 1 < body.length; j++) {
        if (useful(body[j]) && useful(body[j + 1])) lastSeen.set(body[j] + " " + body[j + 1], clip);
      }
    }
    const total = rows => seconds(rows.reduce((sum, r) => sum + r.durationSec, 0));
    return {
      estimatedEnd: cues.some(c => c.estimatedEnd),
      durationSec: cues.reduce((max, c) => Math.max(max, c.end), 0),
      keptSec: total(clips), cutSec: total(cuts), cuts, clips
    };
  }

  function extractPanoptoIds(input) {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const ids = new Set();
    for (const token of String(input || "").trim().split(/\s+/)) {
      if (uuid.test(token)) { ids.add(token.toLowerCase()); continue; }
      if (!/^https:\/\/[a-z0-9-]{1,63}\.cloud\.panopto\.(?:eu|com)(?::443)?\/Panopto\/Pages\/(?:Viewer|Embed|Sessions\/Viewer)\.aspx\?/i.test(token)) continue;
      try {
        const url = new URL(token);
        const params = [...url.searchParams].filter(([k]) => k.toLowerCase() === "id");
        if (params.length === 1 && uuid.test(params[0][1])) ids.add(params[0][1].toLowerCase());
      } catch { /* Ignore malformed entries in a multi-link paste. */ }
    }
    return [...ids];
  }

  global.TalkingFlashcardSlicer = {
    parseTranscript, sliceTranscript, quantifyExtensionNeed, extractPanoptoIds, formatTime
  };
})(window);
