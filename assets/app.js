"use strict";
const $ = s => document.querySelector(s);
const icons = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>',
  music: '<svg viewBox="0 0 24 24" width="40" height="40" fill="currentColor"><path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/></svg>'
};
let tracks = [], current = null;
const audio = $("#audio");

function setTheme(t){ document.documentElement.dataset.theme = t; localStorage.setItem("om-theme", t);
  $("#themeBtn").innerHTML = t === "light" ? icons.moon : icons.sun; }
setTheme(localStorage.getItem("om-theme") || "dark");
$("#themeBtn").onclick = () => setTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light");

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt = s => { if(!isFinite(s)) return "0:00"; s = Math.max(0, Math.floor(s));
  return Math.floor(s/60) + ":" + String(s%60).padStart(2,"0"); };

function render(){
  const q = $("#search").value.trim().toLowerCase();
  const list = tracks.filter(t => t.status === "published" &&
    (!q || (t.title+" "+t.artist+" "+(t.album||"")).toLowerCase().includes(q)));
  const box = $("#catalog");
  if(!list.length){
    box.innerHTML = '<div class="empty"><b>' + (tracks.some(t=>t.status==="published") ? "چیزی پیدا نشد" : "هنوز آهنگی منتشر نشده") +
      '</b>' + (tracks.some(t=>t.status==="published") ? "یه جستجوی دیگه امتحان کن." : "به‌زودی اولین آهنگ‌ها اینجا میان.") + '</div>';
    return;
  }
  box.innerHTML = '<div class="grid">' + list.map(t => `
    <article class="card">
      <div class="cover">${t.cover ? `<img src="${esc(t.cover)}" alt="" loading="lazy" onerror="this.remove()">` : icons.music}</div>
      <div class="body">
        <h3>${esc(t.title)}</h3>
        <div class="artist">${esc(t.artist)}${t.album ? " · " + esc(t.album) : ""}</div>
        <div class="meta">
          ${t.genre ? `<span class="chip">${esc(t.genre)}</span>` : ""}
          ${t.duration ? `<span class="chip">${esc(t.duration)}</span>` : ""}
          <span class="chip">منبع: ${esc(t.sourceName || "—")}</span>
        </div>
        <button class="play-btn" data-play="${esc(t.id)}">${icons.play} پخش</button>
      </div>
    </article>`).join("") + "</div>";
  box.querySelectorAll("[data-play]").forEach(b => b.onclick = () => playTrack(tracks.find(t => t.id === b.dataset.play)));
}

function playTrack(t){
  if(!t) return;
  current = t;
  $("#player").hidden = false;
  $("#pTitle").textContent = t.title;
  $("#pSub").textContent = t.artist + " · منبع: " + (t.sourceName || "—");
  $("#pCover").innerHTML = t.cover ? `<img src="${esc(t.cover)}" alt="">` : icons.music;
  $("#status").textContent = "در حال بارگذاری…"; $("#status").className = "status";
  if(audio.dataset.id !== t.id){ audio.src = t.streamUrl; audio.dataset.id = t.id; }
  audio.play().catch(() => { $("#status").textContent = "پخش شروع نشد. دوباره دکمه پخش رو بزن."; $("#status").className = "status err"; });
}
$("#playBtn").innerHTML = icons.play;
$("#playBtn").onclick = () => { if(!current) return;
  if(audio.paused) audio.play().catch(()=>{}); else audio.pause(); };
audio.addEventListener("play", () => { $("#playBtn").innerHTML = icons.pause; $("#status").textContent = ""; });
audio.addEventListener("pause", () => { $("#playBtn").innerHTML = icons.play; });
audio.addEventListener("waiting", () => { $("#status").textContent = "در حال بارگذاری…"; $("#status").className = "status"; });
audio.addEventListener("playing", () => { $("#status").textContent = ""; });
audio.addEventListener("error", () => { if(!current) return;
  $("#status").innerHTML = 'این آهنگ پخش نشد. <button class="btn" style="padding:4px 14px" onclick="document.querySelector(\'#audio\').load();document.querySelector(\'#audio\').play()">تلاش دوباره</button>';
  $("#status").className = "status err"; });
audio.addEventListener("loadedmetadata", () => { $("#dur").textContent = fmt(audio.duration); });
audio.addEventListener("timeupdate", () => {
  $("#cur").textContent = fmt(audio.currentTime);
  if(audio.duration) $("#seek").value = Math.round(audio.currentTime / audio.duration * 1000);
});
$("#seek").addEventListener("input", e => { if(audio.duration) audio.currentTime = e.target.value / 1000 * audio.duration; });
$("#search").addEventListener("input", render);

fetch("tracks.json?v=" + Date.now())
  .then(r => { if(!r.ok) throw new Error(r.status); return r.json(); })
  .then(d => { tracks = Array.isArray(d) ? d : (d.tracks || []); render(); })
  .catch(() => { $("#catalog").innerHTML = '<div class="empty"><b>کاتالوگ بارگذاری نشد</b>اتصالت رو چک کن و صفحه رو تازه کن.</div>'; });
