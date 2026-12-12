(function(){
  "use strict";
  const slicer=window.TalkingFlashcardSlicer;
  const tenant=/^[a-z0-9-]{1,63}\.cloud\.panopto\.(?:eu|com)$/i;
  const ytID=/^[a-zA-Z0-9_-]{11}$/;
  const uuid=/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
  const labels={youtube:"YouTube",panopto_live:"Panopto",transcript_slice:"Captions only"};
  const fail=message=>{throw new Error(message)};
  function source(input){
    const text=input.trim();
    if(!text) return {sourceType:"transcript_slice",sessionId:""};
    let u;
    try{u=new URL(text)}catch{}
    if(u && u.protocol==="https:" && !u.username && !u.password && !u.port){
      const host=u.hostname.replace(/^(?:www|m|music)\./,"");
      const parts=u.pathname.split("/");
      const id=host==="youtu.be" ? parts[1] :
        host==="youtube.com" && u.pathname==="/watch" ? u.searchParams.get("v") :
        ["youtube.com","youtube-nocookie.com"].includes(host) && ["embed","live","shorts"].includes(parts[1]) ? parts[2] : "";
      if(ytID.test(id))return {sourceType:"youtube",sessionId:id};
    }
    if((u && u.protocol==="https:" && !u.username && !u.password && !u.port && tenant.test(u.hostname) && /^\/Panopto\/Pages\/(?:Viewer|Embed|Sessions\/Viewer)\.aspx$/i.test(u.pathname))){
      const ids=slicer.extractPanoptoIds(text);
      if(ids.length===1 && uuid.test(ids[0]))return {sourceType:"panopto_live",sessionId:ids[0],tenant:u.hostname};
    }
    fail("Use one Panopto viewer link or YouTube video link. Remove it to work with captions only.");
  }
  function url(c,t=c.start){
    const sec=Math.max(0,Math.floor(t));
    if(c.sourceType==="youtube")return `https://www.youtube.com/watch?v=${c.sessionId}&t=${sec}s`;
    if(c.sourceType==="panopto_live")return `https://${c.tenant}/Panopto/Pages/Viewer.aspx?id=${c.sessionId}&start=${sec}`;
    return "";
  }
  function slice(text,title,src){
    const r=slicer.sliceTranscript(text);
    if(!r.clips.length && !r.cuts.length)fail("No usable timed captions. Choose an SRT or VTT file, or paste lines starting with mm:ss. Check that you downloaded captions, not a sign-in page.");
    const items=[...r.clips.map(c=>({...c,decision:"pending"})),...r.cuts.map(c=>({...c,decision:"cut"}))]
      .sort((a,b)=>a.start-b.start).map(c=>({
        ...src,title:c.title || c.reason || "Set aside",prompt:c.summary||"",start:c.start,end:c.end,
        cues:c.enCues,decision:c.decision,reason:c.reason || "",estimated:!!c.estimatedEnd
      }));
    return {title:title.slice(0,160),duration:r.durationSec,items};
  }
  const activeCues=c=>c.cues.filter(([a,b])=>b>c.start && a<c.end);
  function relative(c){
    return activeCues(c).map(([a,b,t])=>[Math.max(0,a-c.start),Math.min(c.end,b)-c.start,t]);
  }
  // A local recall prompt, built exclusively from the active range.
  function board(c) {
    const cues=activeCues(c);
    const text=cues.map(row=>row[2]);
    const samples=[...new Set([0,Math.floor(text.length/2),text.length-1])];
    const steps=samples.map(i=>({title:slicer.formatTime(Math.max(c.start,cues[i][0])),narration:text[i]}));
    const result={kind:"reading",steps};
    const terms=[...new Set(text.join(" ").toLowerCase().match(/\b[a-z]{5,}\b/g)||[])];
    if(terms.length < 3)return result;
    const answer=terms.reduce((a,b)=>a.length>b.length?a:b);
    const word=new RegExp("\\b"+answer+"\\b","ig");
    const line=text.find(t=>t.toLowerCase().split(/\W+/).includes(answer));
    const choices=[answer,...terms.filter(t=>t!==answer).slice(0,2)].sort();
    result.checkpoint={
      prompt:"Which word did the speaker use? “"+line.replace(word,"_____")+"”",
      options:choices.map((t,i)=>({k:"ABC"[i],t,ok:t===answer,
        why:t===answer?line:"Check the exact wording in the captions."}))
    };
    return result;
  }
  function student(set,withNotes){
    const selected=set.items.filter(c=>c.decision==="approved");
    if(!selected.length)fail("Approve a clip before opening the student view.");
    const clips=selected.map(c=>{
      const link=url(c);
      return {title:c.title,prompt:c.prompt,start:c.start,end:c.end,sourceType:c.sourceType,sessionId:c.sessionId,
        url:link,enCues:link?[]:relative(c),board:withNotes?board(c):null};
    });
    return TFStudent.html({title:set.title,clips});
  }
  const error="This draft is incomplete or invalid. Open a teacher draft saved by this version.";
  function restore(text){
    let raw;
    try{raw=JSON.parse(text)}catch{fail(error)}
    const str=(x,n=1000)=>typeof x==="string" && x.length<=n ? x : fail(error);
    const time=x=>Number.isFinite(x) && x>=0 && x<1e8?x:fail(error);
    if(raw?.format!=="TalkingFlashcards/3"|| !Array.isArray(raw.items)||!raw.items.length||raw.items.length>10000)fail(error);
    const set={title:str(raw.title,160),duration:time(raw.duration),items:[]};
    for(const c of raw.items){
      if(!c || !["approved","cut","hidden","pending"].includes(c.decision) || !Array.isArray(c.cues))fail(error);
      const sessionId=str(c.sessionId,36);
      if(!(c.sourceType==="panopto_live" && tenant.test(str(c.tenant,100)) && uuid.test(sessionId) || c.sourceType==="youtube" && ytID.test(sessionId) || c.sourceType==="transcript_slice" && !sessionId))fail(error);
      const cues=c.cues.map(row=>{
        if(!Array.isArray(row)||row.length!==3||time(row[1])<=time(row[0]))fail(error);
        return [row[0],row[1],str(row[2],5000000)];
      });
      const item={sourceType:c.sourceType,sessionId,title:str(c.title),prompt:str(c.prompt),decision:c.decision,
        reason:str(c.reason||""),start:time(c.start),end:time(c.end),cues,estimated:!!c.estimated};
      if(c.sourceType==="panopto_live")item.tenant=c.tenant;
      if(item.end<=item.start||!activeCues(item).length)fail(error);
      set.items.push(item);
    }
    return set;
  }
  window.TFLecture={labels,source,url,slice,activeCues,relative,board,student,restore};
})();
