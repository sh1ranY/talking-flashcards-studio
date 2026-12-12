// A self-contained player shared by the studio and the downloaded student page.
// No remote scripts or iframes are loaded until a viewer asks for the recording.
(function installPlayer(){
  "use strict";
  function mount(container, clip, {onTime = () => {}} = {}) {
    const youtube = clip.sourceType === "youtube";
    const tenant=clip.tenant || (clip.url ? new URL(clip.url).hostname : "");
    const host=/^[a-z0-9-]{1,63}\.cloud\.panopto\.(?:eu|com)$/i.test(tenant) ? "https://"+tenant : "";
    const id = clip.sessionId;
    const start = clip.start, end = clip.end;
    const frame = document.createElement("iframe");
    frame.title = clip.title;
    frame.allow = "autoplay; fullscreen; encrypted-media; picture-in-picture";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.style.cssText = "display:block;width:100%;aspect-ratio:16/9;height:auto;border:0;background:#142a2b;border-radius:10px";
    const note = document.createElement("p");
    note.style.cssText = "margin:8px 0;font:inherit;font-size:13px;line-height:1.5";
    container.replaceChildren(note);
    let closed=false, ready=false, stopped=false, timeout, pending=start;
    const key = "tf"+Math.random().toString(36).slice(2);
    const noop = {cleanup(){container.replaceChildren()},seek(){}};
    if ((!youtube && !host) || !/^https?:$/.test(location.protocol) || !(youtube ? /^[\w-]{11}$/ : /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i).test(id)) {
      note.textContent = "Open the original link for this clip and stop at the displayed end time.";
      return noop;
    }
    const tell = (msg,data="") => {
      if(!closed) frame.contentWindow?.postMessage(JSON.stringify({msg,data,source:"PanoptoEmbed",id:key}),host);
    };
    function seek(time) {
      pending=Math.max(start,Math.min(time,end-0.05));
      stopped=false;
      if (youtube) {
        frame.src=`https://www.youtube-nocookie.com/embed/${id}?start=${Math.floor(pending)}&end=${Math.ceil(end)}&playsinline=1&rel=0&autoplay=1`;
        note.textContent="If embedding is disabled, use the original YouTube link.";
      } else if (ready) {
        tell("iframeSeek",pending);
        tell("iframePlay");
        note.textContent="The player will request a pause at the end of this clip.";
      }
    }
    function receive(event){
      if(closed || event.origin!==host || event.source!==frame.contentWindow) return;
      let msg;
      try { msg = typeof event.data==="string" ? JSON.parse(event.data) : event.data; } catch {return}
      if(msg?.source!=="PanoptoEmbed" || ![key,"*"].includes(msg.id)) return;
      if(msg.msg==="embedIframeReady") tell("iframeLoad");
      if(msg.msg==="iframeLoginShown" || msg.msg==="iframeError"){
        clearTimeout(timeout);
        note.textContent="Sign in or press play in the player. If it stays blank, open the Panopto link instead.";
      }
      if(msg.msg!=="iframeState" || !msg.data) return;
      const t=Number(msg.data.currentTime);
      if(!ready && msg.data.trigger==="iframeStateUpdate") {
        ready=true;
        clearTimeout(timeout);
        seek(pending);
        return;
      }
      if(!ready || !Number.isFinite(t))return;
      if(t>=end){
        if(!stopped || msg.data.isPaused===false) tell("iframePause");
        stopped=true;
        note.textContent="End of clip. Select a caption or replay to watch again.";
      } else if(t>=start-.3){stopped=false;onTime(t)}
    }
    if(youtube) seek(start);
    else {
      note.textContent="Connecting to Panopto…";
      window.addEventListener("message",receive);
      timeout=setTimeout(()=>{note.textContent="Still waiting for Panopto. Try the original link and sign in there."},11000);
      frame.src=host+"/Panopto/Pages/Embed.aspx?"+new URLSearchParams({
        id,remoteEmbed:"true",remoteHost:location.origin,embedApiId:key,
        start:String(start),showtitle:"false",autoplay:"false",interactivity:"none"
      });
    }
    container.prepend(frame);
    return {seek,cleanup(){
      closed=true;
      clearTimeout(timeout);
      window.removeEventListener("message",receive);
      frame.remove();
      note.remove();
    }};
  }
  window.TFPlayer={mount,source:()=>"("+installPlayer.toString()+")();"};
})();
