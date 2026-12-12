(function(){
  "use strict";
  const $=id=>document.getElementById(id);
  const L=window.TFLecture;
  const S=window.TalkingFlashcardSlicer;
  const esc=x=>String(x??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[ch]);
  const pad=n=>String(n).padStart(2,"0");
  const fmt=t=>S.formatTime(Math.floor(t));
  const plural=(n,name="clip")=>n+" "+name+(n===1?"":"s");
  const paths={
    moon:"M20 14a9 9 0 0 1-10-11A9 9 0 1 0 20 14Z",
    sun:"M12 3V1M3 12H1M12 23v-2m9-9h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0",
    gear:"M3 6h8m4 0h6M3 18h3m4 0h11M11 6a2 2 0 1 1 4 0 2 2 0 1 1-4 0M6 18a2 2 0 1 1 4 0 2 2 0 1 1-4 0",
    folder:"M3 19V5h7l2 3h9v11zM3 11h18",lock:"M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 5v2",
    upload:"M12 16V3m-6 6 6-6 6 6M4 15v5h16v-5",download:"M12 3v13m-6-6 6 6 6-6M4 15v5h16v-5",
    arrow:"M4 12h16m-6-6 6 6-6 6",back:"M20 12H4m6-6-6 6 6 6",
    link:"M9 15l6-6M7 10l-2 2a5 5 0 0 0 7 7l2-2m-4-10 2-2a5 5 0 0 1 7 7l-2 2",
    help:"M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2.3L12 13v1m0 3v.2",
    search:"M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6",close:"M6 6l12 12M6 18 18 6",
    play:"M6 3l14 9L6 21Z",check:"M4 12l5 5L20 6",external:"M10 5H4v15h15v-6M9 15 20 4M13 4h7v7",
    undo:"M4 13h10a6 6 0 0 1 6 6M4 13l6-6m-6 6 6 6",edit:"M4 16 17 3l4 4L8 20H4zm10-10 4 4",
    eye:"M2 12Q12-3 22 12Q12 27 2 12ZM15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0"
  };
  const icon=name=>`<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
  document.querySelectorAll("[data-icon]").forEach(e=>e.innerHTML=icon(e.dataset.icon));
  const on=(id,func)=>{if($(id))$(id).onclick=func};
  const btn=(id,label,cls="btn",symbol="",disabled=false)=>`<button type="button" id="${id}" class="${cls}" ${disabled?"disabled":""}>${symbol?icon(symbol):""}${esc(label)}</button>`;
  const ext=(url,title,cls="link")=>`<a class="${cls}" target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(title)} ${icon("external")}</a>`;
  const modal=$("modal");
  let toastTimer;
  function toast(text){
    clearTimeout(toastTimer);
    $("toast").hidden=false;
    $("toast").textContent=text;
    toastTimer=setTimeout(()=>$("toast").hidden=true,3800);
  }
  function dialog(title,body,cls=""){
    modal.className=cls;
    modal.innerHTML=`<div class="line"><h2 id="dialog-heading">${esc(title)}</h2><button class="plain iconbutton" id="cancel" aria-label="Close">${icon("close")}</button></div>${body}<div role="alert" id="dialog-error" class="error"></div>`;
    on("cancel",()=>modal.close());
    if(!modal.open)modal.showModal();
  }
  modal.onclose=()=>{if(!modal.open)modal.replaceChildren()};
  function download(text,type,file){
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([text],{type}));
    link.download=file;
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),45000);
  }
  function plot(){
    const wave=(fn,colour,weight=1.6,opacity=1)=>`<path d="M${Array.from({length:441},(_,i)=>i+","+ (71-46*fn((i-32)*Math.PI/102)).toFixed(2)).join(" L")}" stroke="${colour}" stroke-width="${weight}" opacity="${opacity}" fill="none"/>`;
    $("signal").innerHTML=`<svg viewBox="0 0 440 170">
    <defs><pattern id="dots" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".85" fill="#a0dacb" opacity=".32"/></pattern></defs>
    <rect y="4" width="440" height="133" fill="url(#dots)"/>
    <path stroke="#74ab9e" opacity=".55" d="M0 71H440M32 4V134"/>
    ${wave(t=>Math.sin(t),"#8ddcc6",1.6,.64)}${wave(t=>Math.sin(3*t)/3,"#9cdecd",1.3,.5)}
    ${wave(t=>Math.sin(t)+Math.sin(3*t)/3+Math.sin(5*t)/5,"#ffcb81",2.7)}
    <path stroke="#8ac6b7" opacity=".57" d="M154 7V138M277 7V138" stroke-dasharray="4 5"/>
    <rect x="154" y="4" width="123" height="134" fill="#9bd5b8" opacity=".08"/>
    <g fill="#6ba798"><rect y="147" width="149" height="5" rx="2.5"/><rect x="282" y="147" width="158" height="5" rx="2.5"/></g>
    <rect x="154" y="147" width="123" height="5" rx="2.5" fill="#ffcb81"/>
    <circle cx="154" cy="149" r="5" fill="#ffcb81"/><circle cx="277" cy="149" r="5" fill="#ffcb81"/></svg>`;
  }
  plot();

  // Drafts live only in this tab. One undo history per set, separate from exports.
  const sets=[];
  const history=new WeakMap(),passed=new WeakSet();
  let set=null,index=0,page="home",filter="topics",mode="source",player,capsTimer,excerpt="";
  const clip=()=>set.items[index];
  const count=decision=>set.items.filter(c=>c.decision===decision).length;
  const safeFile=()=>set.title.replace(/[^\p{L}\p{N} -]+/gu,"_").slice(0,65).trim()||"Lecture";
  function clean(){
    player?.cleanup();player=null;
    clearInterval(capsTimer);
  }
  function go(name){
    clean();
    $("toast").hidden=true;
    page=name;
    document.querySelectorAll("main.page").forEach(p=>p.hidden=p.id!==page);
    document.querySelectorAll("nav button").forEach(b=>b.setAttribute("aria-current",b.dataset.page===page?"page":"false"));
    if(page==="home")recent();
    if(page==="review" && set)render();
    window.scrollTo(0,0);
  }
  document.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>go(b.dataset.page));
  on("theme",()=>{
    const dark=document.documentElement.dataset.theme!=="dark";
    document.documentElement.dataset.theme=dark?"dark":"light";
    $("theme").innerHTML=icon(dark?"sun":"moon");
  });
  function openSet(s,i){
    if(!sets.includes(s)){sets.unshift(s);history.set(s,[])}
    set=s;
    index=i??["pending","approved","cut","hidden"].map(state=>s.items.findIndex(c=>c.decision===state)).find(i=>i>=0);
    mode="source";excerpt="";
    filter=filterFor(clip());
    $("search").value="";$("cliplist").scrollTop=0;
    $("nav-review").hidden=false;
    go("review");
  }
  function remember(){
    const stack=history.get(set);
    stack.push({items:set.items.map(c=>({...c})),title:set.title,duration:set.duration,index});
    if(stack.length>35)stack.shift();
  }
  function undo(){
    const prev=history.get(set).pop();
    if(!prev)return;
    Object.assign(set,{items:prev.items,title:prev.title,duration:prev.duration});
    index=prev.index;filter=filterFor(clip());mode="source";excerpt="";
    $("search").value="";
    render();
    toast("Last change undone.");
  }
  function recent(){
    $("recent").hidden=!sets.length;
    $("recent").innerHTML="<h2>Open in this tab</h2>"+sets.map((s,i)=>`<div class="line panel saved">${btn("recent-"+i,s.title,"plain","folder")}<span class="sub">${s.items.filter(c=>c.decision==="approved").length} approved</span>${btn("remove-"+i,"Remove","link")}</div>`).join("");
    sets.forEach((s,i)=>{
      on("recent-"+i,()=>openSet(s));
      on("remove-"+i,()=>{
        dialog("Remove this set?",`<p>Close “${esc(s.title)}” and discard its unsaved changes in this tab? Files on disk are unchanged.</p>${btn("confirm-remove","Remove from tab","btn primary")}`);
        on("confirm-remove",()=>{sets.splice(i,1);if(s===set){set=null;$("nav-review").hidden=true;excerpt="";$("search").value="";
            ["review-top","timeline","listhead","filters","cliplist","stage"].forEach(id=>$(id).replaceChildren())}modal.close();recent()});
      });
    });
  }
  function sourceNote(){
    const note=$("source-note");
    try{
      const src=L.source($("source").value);
      note.textContent=src.sessionId ? L.labels[src.sourceType]+" · Add the matching captions below." : "";
    }catch(e){note.textContent=e.message}
  }
  $("source").oninput=sourceNote;
  function create(text,title){
    const src=L.source($("source").value);
    const s=L.slice(text,title||"Untitled lecture",src);
    $("source").value="";$("pasted").value="";sourceNote();
    $("text-entry").hidden=true;$("drop").hidden=false;$("paste").textContent="Paste captions";
    $("import-error").textContent="";
    openSet(s);
  }
  const importError=err=>$("import-error").textContent=err.message;
  async function fileText(file,draft=false){
    if(file.size>16*1024*1024)throw Error("Select a caption file or a saved draft smaller than 16 MB.");
    if(!draft && !/\.(srt|vtt|txt)$/i.test(file.name))throw Error("Choose a .srt, .vtt or timed .txt file.");
    const bytes=new Uint8Array(await file.arrayBuffer());
    const charset=bytes[0]===255&&bytes[1]===254?"utf-16le":bytes[0]===254&&bytes[1]===255?"utf-16be":"utf-8";
    return new TextDecoder(charset).decode(bytes);
  }
  async function read(file,draft=false){
    $("import-error").textContent="";
    if(!file)return;
    try{
      const raw=await fileText(file,draft);
      if(draft)openSet(L.restore(raw));
      else create(raw,file.name.replace(/\.[^.]+$/,"").replace(/[_]+/g," "));
    }catch(e){importError(e)}
  }
  on("open-draft",()=>$("draft-input").click());
  on("drop",()=>$("file").click());
  for(const id of ["file","draft-input"])$(id).onchange=e=>{read(e.target.files[0],id==="draft-input");e.target.value=""};
  $("drop").ondragover=e=>{e.preventDefault();$("drop").classList.add("over")};
  $("drop").ondragleave=()=>$("drop").classList.remove("over");
  $("drop").ondrop=e=>{
    e.preventDefault();$("drop").classList.remove("over");
    if(e.dataTransfer.files.length!==1)return importError(Error("Drop one caption file for each recording."));
    read(e.dataTransfer.files[0]);
  };
  on("paste",()=>{
    const paste=$("text-entry").hidden;
    $("text-entry").hidden=!paste;$("drop").hidden=paste;
    $("paste").textContent=paste?"Use a file":"Paste captions";
    $("import-error").textContent="";
    if(paste)$("pasted").focus();
  });
  on("use-text",()=>{try{create($("pasted").value,"Lecture notes")}catch(e){importError(e)}});
  on("batch",()=>{
    dialog("Multiple lectures",`<p>Paste one Panopto or YouTube link per line. Match each recording to its captions below. You can review each set from Start.</p>
      <textarea id="links" rows="4" aria-label="Recording links" placeholder="One recording link per line"></textarea>
      ${btn("prepare","Check links","btn primary")}<div id="matches"></div>`);
    on("prepare",()=>{
      const lines=$("links").value.trim().split(/\n/).map(x=>x.trim()).filter(Boolean);
      const sources=new Map();
      for(const [i,line] of lines.entries()){
        try{const src=L.source(line);sources.set(src.sessionId,src)}
        catch(e){$("dialog-error").textContent="Line "+(i+1)+". "+e.message;return}
      }
      if(!sources.size){$("dialog-error").textContent="Enter a recording link first.";return}
      $("links").disabled=true;
      $("prepare").hidden=true;
      $("dialog-error").textContent="";
      const all=Array.from(sources.values());
      $("matches").innerHTML=all.map((src,i)=>`<section class="match">
        <div class="line">${ext(L.url(src,0),pad(i+1)+" · "+L.labels[src.sourceType]+" · "+src.sessionId.slice(0,8))}</div>
        <input aria-label="Captions for recording ${i+1}" type="file" id="match-${i}" accept=".srt,.vtt,.txt"></section>`).join("")+btn("build-multiple","Create sets","btn primary");
      on("build-multiple",async e=>{
        const button=e.currentTarget;
        button.disabled=true;
        try{
          const files=all.map((_,i)=>$("match-"+i).files[0]);
          if(files.some(x=>!x))throw Error("Choose the matching captions for every recording.");
          const output=[];
          for(const [i,file] of files.entries()){
            try{
              const raw=await fileText(file);
              output.push(L.slice(raw,file.name.replace(/\.[^.]+$/,""),all[i]));
            }catch(err){throw Error("Recording "+(i+1)+". "+err.message)}
          }
          if(!button.isConnected||!modal.open)return;
          for(const s of output.reverse()){sets.unshift(s);history.set(s,[])}
          set=sets[0];modal.close();openSet(set);toast("Created "+plural(output.length,"set")+". Switch between them on Start.");
        }catch(err){if(button.isConnected){$("dialog-error").textContent=err.message;button.disabled=false}}
      });
    });
  });
  function demo(){
    const prev=sets.find(s=>s.example);
    if(prev)return openSet(prev);
    const s=L.slice(window.sampleCaptions,"Why waves sound different",L.source(""));
    s.example=true;
    openSet(s);
  }
  on("demo",demo);on("guide-demo",demo);


  const stateText={approved:"✓ Approved",hidden:"Hidden",pending:"To review",cut:"Set aside"};
  const filterFor=c=>c.decision==="cut"?"cut":c.decision==="hidden"?"hidden":"topics";
  function topline(){
    const a=count("approved"),n=count("pending");
    const items=set.items.filter(c=>filterFor(c)==="topics");
    const mins=items.reduce((sum,c)=>sum+c.end-c.start,0);
    const description=set.collection?"Example collection":L.labels[set.items[0].sourceType]+" · "+fmt(set.duration)+" source";
    $("review-top").innerHTML=`<div class="titleblock">
      <div class="tag">${esc(description)}</div>
      <h1>${esc(set.title)}</h1>
      <div class="sub">${plural(items.length)} · ${fmt(mins)} selected for review · ${a} approved ${set.items.some(c=>c.estimated)?" · Check the estimated final end time":""}</div></div>
      <div class="actions">
      ${btn("undo","Undo","plain","undo",!history.get(set).length)}
      ${btn("edit-set","Lecture settings","plain","gear")}
      ${btn("save","Save draft","btn","download")}
      ${n?btn("approve-all","Approve remaining ("+n+")","btn"+(!a?" primary":""),"check"):""}
      ${btn("students","Student view"+(a?" ("+a+")":""),"btn"+(a?" primary":""),"eye",!a)}</div>`;
    timeline();
    on("undo",undo);
    on("edit-set",settings);
    on("save",()=>{download(JSON.stringify({format:"TalkingFlashcards/3",title:set.title,items:set.items,collection:!!set.collection,duration:set.duration}),"application/json",safeFile()+".teacher.json");toast("Private draft downloaded. It includes all captions and hidden clips.")});
    on("approve-all",()=>{
      remember();
      set.items.forEach(c=>{if(c.decision==="pending")c.decision="approved"});
      render(true);toast(plural(n)+" approved. Hidden and set-aside material stays out.");
    });
    on("students",preview);
  }
  function timeline(){
    const bar=$("timeline");
    bar.hidden=set.collection || set.duration<=0;
    if(bar.hidden)return;
    bar.innerHTML=set.items.map((c,i)=>{
      const label=c.title+" · "+fmt(c.start)+" – "+fmt(c.end)+" · "+stateText[c.decision];
      return `<button aria-label="${esc(label)}" title="${esc(label)}" class="segment seg-${c.decision}" aria-current="${i===index}" style="left:${c.start/set.duration*100}%;width:${(c.end-c.start)/set.duration*100}%" data-pos="${i}"></button>`;
    }).join("");
    bar.querySelectorAll("button").forEach(b=>b.onclick=()=>{
      const i=Number(b.dataset.pos);filter=filterFor(set.items[i]);$("search").value="";choose(i,true);
    });
  }
  function visible(){
    const q=$("search").value.toLocaleLowerCase().trim();
    return set.items.map((c,i)=>({c,i})).filter(({c})=>filterFor(c)===filter &&
      (!q || (c.title+" "+c.prompt).toLocaleLowerCase().includes(q)||L.activeCues(c).some(row=>row[2].toLocaleLowerCase().includes(q))));
  }
  function list(){
    const combined=count("approved")+count("pending");
    $("listhead").innerHTML=`<div class="line"><h3>Lecture clips</h3>${!set.collection&&combined>1?btn("shortlist","10-minute set","link"):""}</div>`;
    on("shortlist",shortlist);
    $("filters").innerHTML=[["topics","Topics",combined],["cut","Set aside",count("cut")],["hidden","Hidden",count("hidden")]].map(([key,label,n])=>`<button data-filter="${key}" aria-pressed="${key===filter}" class="${key===filter?"active":""}">${label} ${n}</button>`).join("");
    $("filters").querySelectorAll("button").forEach(b=>b.onclick=()=>{
      filter=b.dataset.filter;$("search").value="";$("cliplist").scrollTop=0;
      const next=visible()[0];
      if(next)choose(next.i,false);else list();
    });
    const box=$("cliplist"),pos=box.scrollTop;
    const result=visible();
    box.innerHTML=result.map(({c,i},n)=>`<button class="item ${i===index?"current":""}" data-index="${i}" aria-current="${i===index}">
      <span class="num">${pad(n+1)}</span>
      <span class="itemtxt"><b>${esc(c.title)}</b><span class="line"><span class="mono">${fmt(c.start)} – ${fmt(c.end)}</span><span class="status ${c.decision}">${stateText[c.decision]}</span></span></span></button>`).join("")||
      `<p class="empty">${$("search").value?"No matching clips in this list.":"No clips in this list."}</p>`;
    box.scrollTop=pos;
    box.querySelectorAll("button").forEach(b=>b.onclick=()=>choose(+b.dataset.index,true));
  }
  $("search").oninput=list;
  function follow(){
    const box=$("cliplist"),target=box.querySelector(".current");
    if(!target)return;
    const t=target.getBoundingClientRect(),b=box.getBoundingClientRect();
    if(t.bottom>b.bottom)box.scrollTop+=t.bottom-b.bottom+4;
    if(t.top<b.top)box.scrollTop-=b.top-t.top+4;
  }
  function choose(i,focus){
    index=i;mode="source";excerpt="";
    list();timeline();stage();follow();
    if(focus && (innerWidth<=850 || $("stage").getBoundingClientRect().top<0))$("stage").scrollIntoView({block:"start"});
  }
  function render(preserve=false){
    topline();list();
    if(!preserve)stage();else decisions();
    follow();
  }
  function decide(value){
    remember();
    const c=clip();c.decision=value;
    if(value==="pending"&&c.reason){
      if(!c.prompt){c.title="Restored passage · "+fmt(c.start);c.prompt="What is the main point of this passage?"}
      filter="topics";$("search").value="";render();return;
    }
    const candidates=visible();
    const next=candidates.find(x=>x.i>index&&x.c.decision==="pending")||candidates.find(x=>x.c.decision==="pending");
    if(next && value!=="pending"){index=next.i;mode="source";excerpt="";render()}
    else{filter=filterFor(c);render(true)}
  }
  function decisions(){
    const c=clip(),d=c.decision;
    $("decision-text").innerHTML=`<span class="status ${d}">${stateText[d]}</span>`;
    $("decision").innerHTML=d==="cut"||d==="hidden"?btn("restore","Restore to review","btn primary","undo"):
      btn("hide","Hide","btn")+(d==="approved"?btn("revoke","Return to review"):btn("approve","Approve clip","btn primary","check"));
    on("hide",()=>decide("hidden"));
    on("approve",()=>decide("approved"));
    on("restore",()=>decide("pending"));on("revoke",()=>decide("pending"));
  }
  // A reversible time budget. Prioritise different terms and short self-contained explanations.
  function shortlist(){
    const pool=set.items.filter(c=>filterFor(c)==="topics" && c.end-c.start<=600);
    let left=600;
    const chosen=new Set(),seen=new Set();
    const terms=c=>(c.title.toLowerCase().match(/[\p{L}]{4,}/gu)||[]).filter(w=>!["this","with","that","from","what"].includes(w));
    const score=c=>{
      const tokens=terms(c);
      const novelty=tokens.filter(w=>!seen.has(w)).length/Math.max(1,tokens.length);
      const distance=chosen.size?Math.min(...Array.from(chosen,x=>Math.abs(c.start-x.start)))/set.duration:1-c.start/set.duration;
      const mainIdea=/^(?:defining|introduction|principles|overview)\b|\b(?:and|vs|versus)\b/i.test(c.title);
      return novelty*.55+distance*1.35+(mainIdea ? .95 : 0)+Math.min(1,c.cues.length/12)*.4-Math.abs(165-(c.end-c.start))/290;
    };
    while(pool.length){
      pool.sort((a,b)=>score(b)-score(a));
      const c=pool.shift();
      if(c.end-c.start>left)continue;
      chosen.add(c);left-=c.end-c.start;terms(c).forEach(w=>seen.add(w));
    }
    if(!chosen.size)return toast("No complete clip fits. Trim a clip first.");
    dialog("A 10-minute selection",`<p>${fmt(600-left)} across ${plural(chosen.size)}. This suggestion favours different parts of the lecture and complete clips that fit the time available.</p>
      <ol>${set.items.filter(c=>chosen.has(c)).map(c=>`<li>${esc(c.title)} · ${fmt(c.end-c.start)}</li>`).join("")}</ol>
      <p>This resets approvals and moves the other topics to Hidden. You can restore them or undo the selection.</p>
      ${btn("apply-short","Review this selection","btn primary")}`);
    on("apply-short",()=>{
      remember();set.items.forEach(c=>{if(filterFor(c)==="topics")c.decision=chosen.has(c)?"pending":"hidden"});
      modal.close();openSet(set);
    });
  }
  function stage(){
    clean();
    const c=clip(),i=set.items.filter(x=>filterFor(x)===filterFor(c)).indexOf(c);
    const selected=set.items.filter(x=>filterFor(x)===filterFor(c));
    $("stage").innerHTML=`<div class="line stagebar"><div class="row">
      <span class="tag">${L.labels[c.sourceType]} · ${pad(i+1)} / ${pad(selected.length)}</span><span id="decision-text"></span></div>
      <div class="row"><span class="mono">${fmt(c.start)} – ${fmt(c.end)} · ${fmt(c.end-c.start)}</span>
      ${c.decision!=="cut"?btn("edit-clip","Edit clip","link","edit"):""}</div></div>
      <h2>${esc(c.title)}</h2>${c.prompt?`<p>${esc(c.prompt)}</p>`:""}
      ${c.reason?`<p class="callout">${c.decision==="cut"?"Outside the current selection. ":"Originally set aside. "}${c.decision==="cut"?"Read or play this passage before deciding whether to restore it.":esc(c.reason)+"."}</p>`:""}
      <div class="line stagebuttons"><div class="actions" id="decision"></div>
      <div class="actions">${btn("prev","Previous","plain","back",i===0)}${btn("next","Next","plain","arrow",i===selected.length-1)}</div></div>
      <div class="tabs">${[["source","Recording & text"],["board","Study notes"],["quiz","Quick check"]].map(([k,v])=>`<button data-mode="${k}" aria-pressed="${mode===k}" class="${mode===k?"active":""}">${v}</button>`).join("")}</div>
      <div id="pane"></div>`;
    decisions();
    on("prev",()=>choose(set.items.indexOf(selected[i-1]),true));
    on("next",()=>choose(set.items.indexOf(selected[i+1]),true));
    on("edit-clip",edit);
    $("stage").querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>{mode=b.dataset.mode;excerpt="";stage()});
    if(mode==="source")recording(c);
    else if(mode==="board")explain(c);
    else quiz(c);
  }
  function recording(c){
    const link=L.url(c),cues=L.activeCues(c),canEmbed=link && /^https?:$/.test(location.protocol);
    $("pane").innerHTML=`<div class="timing">
      ${link?`<div class="line"><div class="actions">${canEmbed?btn("play","Play here","btn primary","play"):""}${ext(link,"Open "+L.labels[c.sourceType]+" at "+fmt(c.start),canEmbed?"btn":"btn primary")}</div><b>Stop at ${fmt(c.end)}</b></div>
      <p class="note">The original link opens the full recording. Stop at the time shown. ${c.sourceType==="panopto_live"?"University sign-in may be required.":""}</p><div id="player"></div>`:
        `<p>Text only. Add the matching recording link in Lecture settings to enable playback and QR codes.</p>`}
      </div>
      <div class="line"><h3>Timed captions</h3>
      <div class="actions">${btn("read","Follow captions","link","play")}${btn("selection","Focus selection","link")}</div></div>
      <div id="roll" class="roll">${cues.map(([a,,t],i)=>`<div class="cue">${link&&!canEmbed?ext(L.url(c,Math.max(a,c.start)),fmt(Math.max(a,c.start)),"mono"):`<button class="mono" data-seek="${i}">${fmt(Math.max(a,c.start))}</button>`}
      <p>${esc(t)}</p><button class="link" data-sketch="${i}">Focus</button></div>`).join("")}</div>
      <p class="note">Check automatic captions against the recording. Select words in the text, then choose Focus selection.</p>`;
    let active=-1,t=c.start,running=false;
    const rows=$("roll").querySelectorAll(".cue");
    function mark(sec){
      t=sec;
      const i=cues.findIndex(([a,b])=>a<=sec && sec<b);
      if(active===i)return;
      rows[active]?.classList.remove("hot");active=i;
      const row=rows[i];
      if(row){
        row.classList.add("hot");
        const frame=$("roll"),rect=row.getBoundingClientRect(),r=frame.getBoundingClientRect();
        if(rect.bottom>r.bottom||rect.top<r.top)frame.scrollTop+=rect.top-r.top-14;
      }
    }
    function stop(){
      running=false;clearInterval(capsTimer);
      if($("read"))$("read").textContent="Follow captions";
    }
    function startPlayer(time){
      stop();
      if(!player){player=TFPlayer.mount($("player"),c,{onTime:mark});if(time!==c.start)player.seek(time)}
      else player.seek(time);
      $("play").textContent="Replay";
      $("player").scrollIntoView({block:"nearest"});
    }
    on("play",()=>startPlayer(c.start));
    on("read",()=>{
      if(running)return stop();
      player?.cleanup();player=null;
      if(t>=c.end)t=c.start;
      const start=performance.now()-t*1000;
      running=true;$("read").textContent="Pause captions";
      capsTimer=setInterval(()=>{mark(Math.min(c.end,(performance.now()-start)/1000));if(t>=c.end)stop()},120);
    });
    $("roll").querySelectorAll("[data-seek]").forEach(b=>b.onclick=()=>{
      const time=Math.max(c.start,cues[+b.dataset.seek][0]);
      stop();mark(time);
      if(canEmbed)startPlayer(time);
    });
    function sketch(text){excerpt=text.slice(0,600);mode="board";stage()}
    $("roll").querySelectorAll("[data-sketch]").forEach(b=>b.onclick=()=>sketch(cues[+b.dataset.sketch][2]));
    $("selection").onmousedown=e=>e.preventDefault();
    on("selection",()=>{
      const s=getSelection();
      if(!s?.toString().trim()||!$("roll").contains(s.anchorNode)||!$("roll").contains(s.focusNode))return toast("Select some caption text first, or choose Focus beside a line.");
      sketch(String(s).trim());
    });
  }


  function precise(t){
    const ms=Math.round(t*1000);
    return fmt(ms/1000)+(ms%1000?"."+String(ms%1000).padStart(3,"0"):"");
  }
  function parseTime(raw){
    const v=raw.trim().replace(",",".");
    if(!/^(?:\d+:)?(?:\d+:)?\d+(?:\.\d{1,3})?$/.test(v))throw Error("Enter a time such as 02:15, 01:03:22 or 135.5.");
    const parts=v.split(":").map(Number);
    if(parts.slice(1).some(n=>n>=60))throw Error("Minutes and seconds after a colon must be under 60.");
    return parts.reduce((n,v)=>n*60+v,0);
  }
  function edit(){
    const c=clip();
    const min=c.cues[0][0],max=c.cues.reduce((end,row)=>Math.max(end,row[1]),0);
    dialog("Edit clip",`<label for="ctitle">Topic</label><input class="field" id="ctitle" maxlength="260" value="${esc(c.title)}">
      <label for="cprompt">Study prompt</label><textarea id="cprompt" maxlength="600" rows="2">${esc(c.prompt)}</textarea>
      <div class="row"><label>Start<input class="field" id="t0" value="${precise(c.start)}"></label><label>End<input class="field" id="t1" value="${precise(c.end)}"></label></div>
      <small>Trim within ${precise(min)} – ${precise(max)}. ${c.estimated?"The last end is estimated. You can extend it by up to 5 minutes.":""} Split at a caption boundary to review two parts separately.</small>
      ${c.cues.length>1?`<label for="split">Split before this line <span>· optional</span></label>
      <select id="split" class="field"><option value="">Keep as one clip</option>${c.cues.slice(1).map(([a,,t],i)=>`<option value="${i+1}">${precise(a)} · ${esc(t.slice(0,62))}</option>`).join("")}</select>`:""}
      <p>Editing returns this clip to review.</p>
      ${btn("apply-clip","Save changes","btn primary")}`);
    on("apply-clip",()=>{
      try{
        const title=$("ctitle").value.trim(),prompt=$("cprompt").value.trim();
        if(!title)throw Error("Add a topic title.");
        const start=parseTime($("t0").value), end=parseTime($("t1").value);
        const next={...c,title,prompt,start,end,decision:"pending"};
        if((start<min-0.001 || end>max+(c.estimated?300:0.001) || end<=start || !L.activeCues(next).length))
          throw Error("Use a valid range within this clip containing at least one caption.");
        const adjustDuration=c.estimated&&end!==c.end&&set.duration===c.end;
        if(c.estimated&&end!==c.end){
          next.cues=c.cues.map(row=>[...row]);
          if(end>next.cues.at(-1)[0])next.cues.at(-1)[1]=end;
          next.estimated=false;
        }
        const split=Number($("split")?.value||0),parts=[next];
        if(split){
          const stamp=next.cues[split][0];
          if(!(start<stamp&&stamp<end&&next.cues[split-1][1]>start))throw Error("Choose a split point inside your edited range.");
          const right={...next,title:title.slice(0,242)+" · Part 2",start:stamp,cues:next.cues.slice(split)};
          next.end=stamp;next.cues=next.cues.slice(0,split);next.estimated=false;
          parts.push(right);
        }
        remember();if(adjustDuration)set.duration=end;set.items.splice(index,1,...parts);
        modal.close();openSet(set,index);
      }catch(e){$("dialog-error").textContent=e.message}
    });
  }
  function settings(){
    const url=L.url(set.items[0],0);
    dialog("Lecture settings",`<label for="stitle">Title on the student page</label>
    <input id="stitle" class="field" maxlength="160" value="${esc(set.title)}">
    ${!set.collection?`<label for="surl">Recording link</label><input class="field" id="surl" value="${esc(url)}" placeholder="Panopto or YouTube">
    <p>Changing the source returns approved clips to review. Check that the recording matches the captions.</p>`:""}
    ${btn("update","Save lecture","btn primary")}`);
    on("update",()=>{
      try{
        const title=$("stitle").value.trim();
        if(!title)throw Error("Enter a title.");
        const src=set.collection?null:L.source($("surl").value);
        remember();set.title=title;
        if(src&&L.url(src,0)!==url)set.items.forEach(c=>{
          delete c.tenant;Object.assign(c,src);if(c.decision==="approved")c.decision="pending";
        });
        modal.close();render();
      }catch(e){$("dialog-error").textContent=e.message}
    });
  }
  function preview(){
    clean();
    const chosen=set.items.filter(c=>c.decision==="approved"),links=chosen.filter(c=>L.url(c)).length;
    dialog("Student view",`<div class="actions">
      <b>${plural(chosen.length)} · ${links} QR ${links===1?"code":"codes"}</b>
      ${btn("mobile","Phone width","plain")}
      ${btn("print","Print / PDF","btn")}
      ${btn("export","Download HTML","btn primary","download")}</div>
      <label class="check"><input id="notes" type="checkbox"><span>Add study notes and checks to the HTML. Review these separately. This includes extracts from the approved captions, even for linked recordings.</span></label>
      <small>${chosen.some(c=>c.sourceType==="transcript_slice")?"Text-only clips include their captions. ":""}${links?"Links open the original recording with its existing permissions. ":""}Nothing is posted online.</small>
      <iframe id="student-frame" title="Student page preview"></iframe>`,"preview");
    let html;
    function refresh(){
      html=L.student(set,$("notes").checked);
      $("print").disabled=true;
      $("student-frame").onload=()=>{if($("print"))$("print").disabled=false};
      $("student-frame").srcdoc=html;
    }
    $("notes").onchange=refresh;refresh();
    on("mobile",()=>{$("mobile").textContent=modal.classList.toggle("narrow")?"Full width":"Phone width"});
    on("export",()=>download(html,"text/html;charset=utf-8",safeFile()+" - revision.html"));
    on("print",()=>{$("student-frame").contentWindow.focus();$("student-frame").contentWindow.print()});
    modal.addEventListener("close",()=>{if(page==="review")stage()},{once:true});
  }
  function explain(c){
    const notes=L.board(c);
    $("pane").innerHTML=`<div class="timing">
      <h3>${excerpt?"Selected passage":"Reading anchors"}</h3>
      <p>Read aloud, cover the words and explain the idea from memory.</p></div>
      ${excerpt?`<p class="callout">${esc(excerpt)}</p>${btn("show-all","Show all anchors")}`:
        notes.steps.map(step=>`<div class="cue"><span class="mono">${esc(step.title)}</span><p>${esc(step.narration)}</p></div>`).join("")}`;
    on("show-all",()=>{excerpt="";explain(c)});
  }
  function quiz(c){
    const b=L.board(c),cp=b.checkpoint;
    if(!cp){$("pane").innerHTML="<p>No reliable question for this short passage. Read the captions and explain the main idea in your own words.</p>";return}
    $("pane").innerHTML=`<div id="quiz"><small>Caption recall ${passed.has(c)?" · Previously answered correctly":""}</small>
      <h3>${esc(cp.prompt)}</h3>${cp.options.map((o,i)=>btn("choice-"+i,o.k+". "+o.t)).join("")}
      <p id="feedback" role="status"></p></div>`;
    cp.options.forEach((o,i)=>on("choice-"+i,e=>{
      $("quiz").querySelectorAll("button").forEach(b=>b.className="btn");
      e.currentTarget.classList.add(o.ok?"right":"wrong");
      $("feedback").textContent=(o.ok?"Correct. ":"Try again. ")+o.why;
      if(o.ok)passed.add(c);
    }));
  }
  go("home");
})();
