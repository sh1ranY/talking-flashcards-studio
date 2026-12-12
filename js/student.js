/* Build the standalone student handout. Only explicitly selected fields cross
   into it. Links and native disclosures work without the enhancement script. */
(function (global) {
  "use strict";

  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  const num = n => Number.isFinite(Number(n)) ? Math.max(0, Number(n)) : 0;
  const pad = n => String(n).padStart(2, "0");
  const list = value => Array.isArray(value) ? value : [];
  function clock(sec, hours = false) {
    const t = Math.floor(num(sec));
    return (hours || t >= 3600 ? pad(Math.floor(t / 3600)) + ":" : "") +
      pad(Math.floor(t / 60) % 60) + ":" + pad(t % 60);
  }

  // Discard unrelated query parameters, fragments and credentials. The link,
  // QR and player must refer to the same source, including after a trim.
  function source(c) {
    if (!c.url || !(c.end > c.start)) return null;
    const id = String(c.sessionId || "");
    let u;
    try { u = new URL(c.url); } catch { return null; }
    if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
    const t = Math.floor(c.start);
    if (c.sourceType === "youtube" && /^[\w-]{11}$/.test(id) &&
        /^(?:www\.)?youtube\.com$/.test(u.hostname) && u.pathname === "/watch" && u.searchParams.get("v") === id) {
      return { name: "YouTube", url: "https://www.youtube.com/watch?v=" + id + "&t=" + t + "s" };
    }
    if (c.sourceType === "panopto_live" && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id) &&
        /^[a-z0-9-]{1,63}\.cloud\.panopto\.(?:eu|com)$/i.test(u.hostname) && u.pathname.toLowerCase() === "/panopto/pages/viewer.aspx" &&
        u.searchParams.get("id")?.toLowerCase() === id.toLowerCase()) {
      return { name: "Panopto", url: u.origin + "/Panopto/Pages/Viewer.aspx?id=" + id + "&start=" + t };
    }
    return null;
  }

  function studyNotes(board) {
    if (!board) return "";
    const steps = list(board.steps).filter(s => s && (s.title || s.narration));
    const label = "Reading notes";
    const notes = steps.length || board.takeaway ? `<details><summary>${esc(label)}</summary>
        ${steps.length ? `<ol>${steps.map(s => `<li><b>${esc(s.title)}</b> ${esc(s.narration)}</li>`).join("")}</ol>` : ""}
        ${board.takeaway ? `<p class="takeaway">${esc(board.takeaway)}</p>` : ""}
      </details>` : "";
    const q = board.checkpoint;
    const options = list(q?.options).filter(o => o && o.t);
    if (!q?.prompt || options.length < 2 || !options.some(o => o.ok === true)) return notes;
    return notes + `<details><summary>Quick check</summary><p><b>${esc(q.prompt)}</b></p>
      <p class="hint">Choose an answer to see the reasoning.</p>
      ${options.map((opt, i) => `<details class="choice">
        <summary>${esc(opt.k || (i + 1))}. ${esc(opt.t)}</summary>
        <p><b>${opt.ok === true ? "Correct." : "Try again."}</b> ${esc(opt.why)}</p>
      </details>`).join("")}
    </details>`;
  }

  function card(c, i) {
    const {start, end, link} = c;
    const title = esc(c.title || "Topic " + (i + 1));
    const cues = list(c.enCues).filter(a => Array.isArray(a) && a[2] && num(a[1]) > num(a[0]))
      .map(a => [num(a[0]), num(a[1]), String(a[2])]);
    const kind = link ? link.name : cues.length ? "Transcript" : "Study card";
    const label = `${kind}${end > start ? " &middot; " + clock(start) + " &ndash; " + clock(end) : ""}`;
    const range = end > start ? `<small>${clock(end - start)}</small>` : "";
    const href = link ? `href="${esc(link.url)}" target="_blank" rel="noopener noreferrer"` : "";
    const qr = link ? global.renderQRSvg(link.url, 164, 4) : "";
    const recording = link ? `
      <div class="actions">
        <button class="play" type="button" hidden aria-controls="player-${i}" aria-expanded="false">Play here</button>
        <a class="watch" ${href}>Open ${link.name} at ${clock(start)} <span aria-hidden="true">↗</span></a>
        <span class="stop">Stop at <b>${clock(end)}</b></span>
      </div>
      <div class="player" id="player-${i}" hidden data-source="${esc(c.sourceType)}" data-session="${esc(c.sessionId)}" data-start="${start}" data-end="${end}"></div>` : "";
    const transcript = cues.length ? `<details ${!link ? "open" : ""}><summary>Transcript</summary>
      <div class="cues">${cues.map(([a,,text]) => `<p><time>${clock(start+a)}</time> ${esc(text)}</p>`).join("")}</div>
    </details>` : "";
    const notes = studyNotes(c.board);
    const printedText = link ? "" : cues.length ? `<p class="paper">${esc(cues.map(cue => cue[2]).join(" "))}</p>`

      : c.board?.takeaway ? `<p class="paper">${esc(c.board.takeaway)}</p>` : "";
    return `<article id="card-${i + 1}" aria-labelledby="topic-${i}">
      <div class="main${link ? " linked" : ""}">
        <div class="tile"><span>${pad(i + 1)}</span>${range}</div>
        <div class="copy">
          <div class="label">${label}</div>
          <h2 id="topic-${i}">${title}</h2>
          ${c.prompt ? `<p class="question">${esc(c.prompt)}</p>` : ""}
        </div>
        ${qr ? `<a class="qr" ${href} aria-label="Open ${title} on ${link.name}">${qr}</a>` : ""}
        ${recording}
      </div>
      ${printedText}
      ${transcript || notes ? `<div class="extras">${transcript}${notes}</div>` : ""}
    </article>`;
  }

  // This function is serialised into the download. It has no editor state.
  function enhance() {
    const search = document.querySelector("input");
    const status = document.getElementById("results");
    const articles = Array.from(document.querySelectorAll("article"));
    const terms = articles.map(a => a.textContent.toLowerCase());
    const printButton = document.getElementById("print");
    let active;
    function close() {
      if (!active) return;
      const {target, button, controller} = active;
      active = null;
      controller?.cleanup?.();
      target.replaceChildren();
      target.hidden = true;
      button.textContent = "Play here";
      button.setAttribute("aria-expanded", "false");
    }
    if (window.TFPlayer && /^https?:$/.test(location.protocol)) {
      document.querySelectorAll(".play").forEach(button => {
        const target = document.getElementById(button.getAttribute("aria-controls"));
        const article = button.closest("article");
        const {source, session, start, end} = target.dataset;
        button.hidden = false;
        button.addEventListener("click", () => {
          const same = active?.button === button;
          close();
          if (same) return;
          button.textContent = "Close player";
          button.setAttribute("aria-expanded", "true");
          target.hidden = false;
          const clip = {sourceType: source, sessionId: session, start: Number(start), end: Number(end),
            url: article.querySelector(".watch").href, title: article.querySelector("h2").textContent};
          active = {target, button};
          try {
            active.controller = window.TFPlayer.mount(target, clip, {onTime() {}});
          } catch {
            target.textContent = "Playback is unavailable here. Use the recording link above.";
          }
        });
      });
    }
    if (search) {
      search.closest(".search").hidden = false;
      search.addEventListener("input", () => {
        const words = search.value.toLowerCase().trim().split(/\s+/);
        let count = 0;
        articles.forEach((a, i) => {
          const show = words.every(w => terms[i].includes(w));
          a.classList.toggle("filtered", !show);
          if (show) count++;
          else {
            if (active && a.contains(active.button)) close();
          }
        });
        status.textContent = count ? count + " of " + articles.length : "No matches";
        document.getElementById("empty").hidden = count > 0;
      });
      document.getElementById("reset").onclick = () => {
        search.value = "";
        search.dispatchEvent(new Event("input"));
        search.focus();
      };
    }
    if (printButton) {
      printButton.hidden = false;
      printButton.onclick = () => window.print();
    }
    addEventListener("pagehide", close);
  }

  const styles = `
    :root{--ink:#123e3a;--green:#09675c;--muted:#486561;--line:#d8e1d9;--wash:#ebf6f1;--paper:#f8f7f1}
    *{box-sizing:border-box}
    [hidden],.paper{display:none!important}
    body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;overflow-wrap:anywhere}
    main,header,footer{max-width:960px;padding-inline:clamp(14px,4vw,38px);margin:auto}
    header,.brand,.search,.actions,.tile{display:flex;align-items:center}
    header{justify-content:space-between;gap:12px}
    header{padding-top:22px;padding-bottom:20px}
    .brand{font-weight:700;letter-spacing:-.035em;gap:10px;font-size:18px}
    .brand svg{width:32px;flex:none}
    h1,h2,p{margin:0}
    h1,h2{font-family:Georgia,"Times New Roman",serif;text-wrap:pretty}
    h1{font-weight:normal;font-size:clamp(32px,5vw,52px);line-height:1.1;letter-spacing:-.03em;margin:12px 0 16px}
    h2{font-size:clamp(21px,3vw,26px);line-height:1.2;letter-spacing:-.018em}
    .intro{padding:28px 0 24px;border-top:1px solid #becfc4}
    .label{color:var(--green);font-size:12px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;font-variant-numeric:tabular-nums}
    .guide,.hint,.question,.stop,footer{color:var(--muted)}
    .guide{font-size:15px;max-width:78ch}
    .question{margin-top:7px}
    .search{width:100%;border:1px solid #b8cec4;background:white;border-radius:12px;gap:10px;padding:0 14px;margin-bottom:22px}
    .search input{min-width:0;width:100%;font:inherit;border:none;background:none;color:inherit;padding:11px 0}
    .search svg{width:20px;flex:none}
    .search output{white-space:nowrap;color:var(--green);font-size:14px}
    a,button,summary{cursor:pointer;color:var(--green)}
    :focus-visible{outline:3px solid #be7207;outline-offset:3px}
    button,.watch{font:600 15px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;border-radius:10px;border:1px solid #aec7bb;padding:10px 15px;background:transparent;text-decoration:none}
    button:hover,.choice:hover{background:var(--wash)}
    #print{font-size:14px}
    #print svg{flex:none;width:17px}
    .watch,.play[aria-expanded="true"]{background:var(--green);border-color:var(--green);color:white}
    .watch:hover{background:var(--ink);text-decoration:underline}
    #empty{padding:16px;text-align:center}
    #empty button{margin-left:10px}
    article{background:white;border-radius:18px;border:1px solid var(--line);padding:23px;margin-bottom:18px;box-shadow:0 3px 8px #143d3405}
    .main{display:grid;grid-template-columns:78px minmax(0,1fr) auto;align-items:start;gap:15px 20px}
    .tile{grid-column:1;grid-row:1;flex-direction:column;justify-content:center;min-height:84px;background:var(--wash);color:var(--green);border-radius:12px;line-height:1.1;padding:12px 6px}
    .tile span{font:30px/1 Georgia,serif;letter-spacing:-.03em}
    .tile small{font:600 12px/1.2 ui-monospace,monospace;margin-top:8px}
    .copy{grid-column:2/-1}
    .linked .copy{grid-column:2}
    .copy .label{margin-bottom:6px}
    .qr{grid-column:3;grid-row:1/3;align-self:center;display:block;padding:4px;line-height:0;border:1px solid var(--line);border-radius:10px}
    .qr svg{width:108px;height:auto}
    .actions{grid-column:2;gap:10px 14px;flex-wrap:wrap}
    .stop{font-size:14px}
    .stop b{font-variant-numeric:tabular-nums;color:#835509}
    .player{grid-column:1/-1;min-width:0}
    video{display:block;background:var(--ink);border-radius:10px;margin:16px auto 0;width:min(100%,680px);aspect-ratio:16/9}
    .extras{margin-top:16px}
    details{border-top:1px solid var(--line)}
    summary{padding:12px 0;font-weight:600;font-size:15px}
    summary:hover{text-decoration:underline}
    details[open]{padding-bottom:12px}
    details:last-child:not([open])>summary{margin-bottom:-10px}
    ol{margin:0;padding-left:22px}
    li+li,.hint,.takeaway{margin-top:8px}
    .takeaway{background:var(--wash);padding:12px;border-radius:8px}
    .hint{font-size:14px}
    .choice{border:1px solid var(--line);border-radius:10px;padding-inline:14px;margin-top:10px}
    .choice:last-child:not([open])>summary{margin-bottom:0}
    .cues{max-height:22rem;overflow:auto}
    .cues p{display:grid;grid-template-columns:auto 1fr;gap:10px;margin:5px 0}
    time{font:13px/1.9 ui-monospace,monospace;color:var(--green)}
    footer{padding-top:10px;padding-bottom:44px;text-align:center;font-size:14px}
    @media screen{
      .filtered{display:none}
    }
    @media screen and (max-width:700px){
      .main{grid-template-columns:58px minmax(0,1fr);gap:12px}
      .actions,.player{grid-column:1/-1}
      .qr{display:none}
      article{padding:16px;border-radius:14px}
      .tile{min-height:68px;padding:8px 2px}
      .tile span{font-size:25px}
      .tile small{font-size:11px}
      .brand{font-size:16px;gap:7px}
      .brand svg{width:27px}
      #print{padding:8px 10px}
      #print span{display:none}
      .intro{padding:20px 0}
      .actions{gap:10px}
    }
    @media screen and (max-width:400px){
      .copy .label{font-size:11px;letter-spacing:.03em}
      .actions button,.watch{font-size:14px;padding:8px 10px}
      .stop{font-size:13px}
      .search{gap:6px;padding:0 10px}
    }
    @page{margin:14mm}
    @media print{
      body{background:white;font-size:10pt;line-height:1.35}
      main,header,footer{padding:0;max-width:none}
      .search,button,.extras,video,.player,#empty,footer{display:none!important}
      .paper{display:block!important;margin-top:2mm}
      header{padding-bottom:3mm}
      .brand{font-size:11pt}
      .brand svg{width:20px}
      h1{font-size:22pt;margin:2mm 0}
      h2{font-size:13pt}
      .intro{padding:3mm 0 5mm;break-after:avoid}
      .label,.guide,.stop,.watch{font-size:9pt}
      article{border:none;border-top:1px solid #9ab2a6;box-shadow:none;border-radius:0;break-inside:avoid;padding:3mm 0;margin:0}
      .main{grid-template-columns:15mm minmax(0,1fr) auto;gap:1.5mm 4mm;align-items:center}
      .tile{min-height:0;color:var(--ink);background:none;border:1px solid #b4c6ba;padding:2mm 0;border-radius:2mm}
      .tile span{font-size:17pt}
      .tile small{font-size:8pt;margin-top:1mm}
      .qr{border:none;padding:0}
      .qr svg{width:28mm;height:28mm}
      .copy .label{margin-bottom:1mm}
      .actions{gap:2mm 4mm}
      .watch{min-height:0;color:var(--green);background:none;padding:0;border:none;text-decoration:underline}
      .question{margin-top:1mm}
      .worksheet article{padding:5mm 0}
      .worksheet h2{font-size:15pt}
      .worksheet .question{font-size:11pt}
      .worksheet .label,.worksheet .guide,.worksheet .watch,.worksheet .stop{font-size:10pt}
      .worksheet .qr svg{width:32mm;height:32mm}
      .worksheet .main{gap:2.5mm 4mm}
      .worksheet article::after{display:block;content:"In your own words";color:var(--muted);font-size:9pt;font-weight:600;margin:3mm 2mm 0 19mm;border-bottom:1px solid #c4cfc7;height:10mm}
      .worksheet article{position:relative;padding-bottom:13mm}
      .worksheet article::before{display:block;content:"";position:absolute;bottom:5mm;left:19mm;right:2mm;border-bottom:1px solid #c4cfc7}
    }`;

  function html({title = "Revision deck", clips = []} = {}) {
    const cards = list(clips).map(c => {
      const item = {...c, start:num(c.start), end:num(c.end)};
      item.link = source(item);
      return item;
    });
    const count = cards.length;
    const online = cards.some(c => c.link);
    const panopto = cards.some(c => c.link?.name === "Panopto");
    const duration = cards.reduce((sum,c) => sum + Math.max(0, c.end - c.start), 0);
    const heading = esc(title || "Revision deck");
    const icon = (path) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
    const guide = online ? "Open the recording link or scan the printed QR code. Stop at the end time shown." +
      (panopto ? " Panopto may ask you to sign in with a university account that has access." : "") :
      count ? "Work through the topics at your own pace." : "This deck has no cards.";
    const player = online && global.TFPlayer?.source ? global.TFPlayer.source() : "";
    const script = (player + "\n;(" + enhance.toString() + ")();").replace(/<\/script/gi, "<\\/script");
    return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="x-dns-prefetch-control" content="off"><meta name="referrer" content="strict-origin-when-cross-origin">
<title>${heading} · Talking Flashcards</title><style>${styles}</style></head>
<body><header>
  <div class="brand"><svg aria-hidden="true" viewBox="0 0 36 36"><rect x="1" y="4" width="28" height="29" rx="7" fill="#ebb758"/>
    <rect x="6" y="1" width="29" height="29" rx="7" fill="#09675c"/><path d="M17 9v13l10-6.5z" fill="white"/></svg>Talking Flashcards</div>
  ${count ? `<button type="button" id="print" hidden aria-label="Print all cards or save as PDF">${icon("M7 8V3h10v5M7 17H3V8h18v9h-4M7 14h10v7H7zM17 11h.1")}Print<span>all cards</span></button>` : ""}
</header>
<main class="${count<=3 && cards.every(c=>c.link)?"worksheet":""}">
  <div class="intro">
    <div class="label">Revision deck &nbsp;·&nbsp; ${count} card${count === 1 ? "" : "s"}${duration ? " &nbsp;·&nbsp; " + clock(duration) + " total" : ""}</div>
    <h1>${heading}</h1><p class="guide">${guide}</p>
  </div>
  ${count > 1 ? `<div class="search" hidden>${icon("M17 17l5 5M19 10.5A8.5 8.5 0 1 1 2 10.5a8.5 8.5 0 1 1 17 0")}
    <input type="search" placeholder="Search this deck" aria-label="Search this deck" autocomplete="off"><output id="results" aria-live="polite">${count} of ${count}</output>
  </div><p id="empty" hidden>Try another search.<button type="button" id="reset">Show all</button></p>` : ""}
  ${cards.map(card).join("\n")}
</main>
<footer>${online ? "Recording links open in a new tab. Access is managed by the original provider." : "Talking Flashcards"}</footer>
<script>${script}</script>
</body></html>`;
  }

  global.TFStudent = {html};
})(window);
