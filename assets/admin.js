"use strict";
const $ = s => document.querySelector(s);
const REPO = "Amir3M/open-media";
const API = "https://api.github.com";
let token = localStorage.getItem("om-token") || "";
let tracks = [], tracksSha = null, editingId = null, coverData = null;

const icons = {
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/></svg>'
};
function setTheme(t){ document.documentElement.dataset.theme = t; localStorage.setItem("om-theme", t);
  $("#themeBtn").innerHTML = t === "light" ? icons.moon : icons.sun; }
setTheme(localStorage.getItem("om-theme") || "dark");
$("#themeBtn").onclick = () => setTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light");

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function msg(el, text, ok){ el.textContent = text; el.className = "msg show " + (ok ? "ok" : "err"); }
function clearMsg(el){ el.className = "msg"; el.textContent = ""; }
const b64encode = str => btoa(String.fromCharCode(...new TextEncoder().encode(str)));
const b64decode = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g,"")), c => c.charCodeAt(0)));

async function gh(path, opts = {}){
  const r = await fetch(API + path, { ...opts, headers: {
    "Accept": "application/vnd.github+json",
    "Authorization": "Bearer " + token,
    "X-GitHub-Api-Version": "2022-11-28",
    ...(opts.body ? {"Content-Type": "application/json"} : {})
  }});
  if(!r.ok){
    let detail = "";
    try { detail = (await r.json()).message || ""; } catch(e){}
    throw new Error(r.status + (detail ? " — " + detail : ""));
  }
  return r.status === 204 ? null : r.json();
}

async function loadTracks(){
  const f = await gh(`/repos/${REPO}/contents/tracks.json`);
  tracksSha = f.sha;
  const data = JSON.parse(b64decode(f.content));
  tracks = Array.isArray(data) ? data : (data.tracks || []);
  renderList();
}
async function saveTracks(message){
  const body = { message, content: b64encode(JSON.stringify({ tracks }, null, 2) + "\n"), sha: tracksSha };
  const r = await gh(`/repos/${REPO}/contents/tracks.json`, { method: "PUT", body: JSON.stringify(body) });
  tracksSha = r.content.sha;
}

function renderList(){
  const q = $("#adminSearch").value.trim().toLowerCase();
  const st = $("#statusFilter").value;
  const list = tracks.filter(t => (!st || t.status === st) &&
    (!q || (t.title+" "+t.artist).toLowerCase().includes(q)));
  $("#trackList").innerHTML = list.length ? list.map(t => `
    <div class="item">
      ${t.cover ? `<img src="${esc(t.cover)}" alt="">` : '<div class="ph"></div>'}
      <div class="grow">
        <div class="t">${esc(t.title)}</div>
        <div class="hint">${esc(t.artist)} · منبع: ${esc(t.sourceName || "—")}</div>
      </div>
      <span class="badge ${t.status === "published" ? "pub" : ""}">${t.status === "published" ? "منتشرشده" : "پیش‌نویس"}</span>
      <button class="btn" data-edit="${esc(t.id)}">ویرایش</button>
      <button class="btn" data-toggle="${esc(t.id)}">${t.status === "published" ? "پیش‌نویس کن" : "منتشر کن"}</button>
      <button class="btn danger" data-del="${esc(t.id)}">حذف</button>
    </div>`).join("")
    : '<div class="empty"><b>هنوز آهنگی ثبت نشده</b>اولین آهنگ رو از فرم بالا اضافه کن.</div>';
  $("#trackList").querySelectorAll("[data-edit]").forEach(b => b.onclick = () => startEdit(b.dataset.edit));
  $("#trackList").querySelectorAll("[data-toggle]").forEach(b => b.onclick = () => toggleStatus(b.dataset.toggle));
  $("#trackList").querySelectorAll("[data-del]").forEach(b => b.onclick = () => deleteTrack(b.dataset.del));
}

const fields = ["title","artist","album","genre","language","duration","releaseDate","quality",
  "description","cover","sourceName","sourceUrl","streamUrl","status"];
function readForm(){
  const t = {};
  fields.forEach(f => t[f] = $("#f-" + f).value.trim());
  return t;
}
function fillForm(t){
  fields.forEach(f => $("#f-" + f).value = t[f] || (f === "status" ? "published" : ""));
  updateCoverPreview(); updateDriveHint();
}
function resetForm(){
  editingId = null; coverData = null;
  fillForm({ status: "published" });
  $("#coverFile").value = "";
  $("#formTitle").textContent = "افزودن آهنگ جدید";
  $("#saveBtn").textContent = "ذخیره و انتشار";
  $("#cancelEditBtn").hidden = true;
}
function startEdit(id){
  const t = tracks.find(x => x.id === id); if(!t) return;
  editingId = id; coverData = null; fillForm(t);
  $("#formTitle").textContent = "ویرایش: " + t.title;
  $("#saveBtn").textContent = "ذخیره تغییرات";
  $("#cancelEditBtn").hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
}
$("#cancelEditBtn").onclick = resetForm;

function driveConvert(url){
  const m = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([A-Za-z0-9_-]+)/);
  return m ? { id: m[1], direct: "https://drive.google.com/uc?export=download&id=" + m[1] } : null;
}
function updateDriveHint(){
  const v = $("#f-streamUrl").value.trim();
  const d = driveConvert(v);
  $("#driveHint").textContent = d
    ? "لینک گوگل درایو تشخیص داده شد و هنگام ذخیره به لینک پخش مستقیم تبدیل می‌شه. مطمئن شو فایل در درایو روی «هر کسی که لینک را دارد» تنظیم شده."
    : "";
}
$("#f-streamUrl").addEventListener("input", updateDriveHint);

function updateCoverPreview(){
  const v = $("#f-cover").value.trim();
  $("#coverPreview").innerHTML = v ? `<img src="${esc(v)}" alt="">` : "بدون کاور";
}
$("#f-cover").addEventListener("input", () => { coverData = null; updateCoverPreview(); });
$("#coverFile").addEventListener("change", e => {
  const file = e.target.files[0]; if(!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    coverData = { name: file.name, base64: String(reader.result).split(",")[1] };
    $("#coverPreview").innerHTML = `<img src="${reader.result}" alt="">`;
  };
  reader.readAsDataURL(file);
});

async function uploadCover(){
  const safe = coverData.name.replace(/[^\w.\-]+/g, "_");
  const path = "covers/" + Date.now() + "-" + safe;
  await gh(`/repos/${REPO}/contents/${path}`, { method: "PUT",
    body: JSON.stringify({ message: "Add cover " + safe, content: coverData.base64 }) });
  return "../" + path;
}

$("#saveBtn").onclick = async () => {
  clearMsg($("#formMsg"));
  const t = readForm();
  if(!t.title || !t.artist || !t.sourceName || !t.streamUrl){
    msg($("#formMsg"), "عنوان، خواننده، نام منبع و لینک پخش اجباری‌اند.", false); return;
  }
  try { new URL(t.streamUrl); } catch(e){ msg($("#formMsg"), "لینک پخش معتبر نیست.", false); return; }
  const d = driveConvert(t.streamUrl);
  if(d){
    if(!t.sourceUrl) t.sourceUrl = t.streamUrl;
    t.streamUrl = d.direct;
    if(!t.sourceName) t.sourceName = "Google Drive";
  }
  const dup = tracks.find(x => x.streamUrl === t.streamUrl && x.id !== editingId);
  if(dup && !confirm("این لینک قبلاً برای «" + dup.title + "» ثبت شده. باز هم ذخیره کنم؟")) return;
  $("#saveBtn").disabled = true;
  try {
    if(coverData) t.cover = await uploadCover();
    if(editingId){
      const i = tracks.findIndex(x => x.id === editingId);
      tracks[i] = { ...tracks[i], ...t };
      await saveTracks("Update track: " + t.title);
      msg($("#formMsg"), "تغییرات ذخیره شد. تا یک دقیقه دیگه روی سایت دیده می‌شه.", true);
    } else {
      t.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      t.createdAt = new Date().toISOString();
      tracks.unshift(t);
      await saveTracks("Add track: " + t.title);
      msg($("#formMsg"), "آهنگ ذخیره شد. تا یک دقیقه دیگه روی سایت دیده می‌شه.", true);
    }
    resetForm(); renderList();
  } catch(e){
    msg($("#formMsg"), "ذخیره نشد: " + e.message + " — توکن و دسترسی Contents رو چک کن.", false);
    loadTracks().catch(()=>{});
  } finally { $("#saveBtn").disabled = false; }
};

async function toggleStatus(id){
  const t = tracks.find(x => x.id === id); if(!t) return;
  t.status = t.status === "published" ? "draft" : "published";
  try { await saveTracks((t.status === "published" ? "Publish: " : "Unpublish: ") + t.title); renderList(); }
  catch(e){ msg($("#listMsg"), "انجام نشد: " + e.message, false); loadTracks().catch(()=>{}); }
}
async function deleteTrack(id){
  const t = tracks.find(x => x.id === id); if(!t) return;
  if(!confirm("«" + t.title + "» حذف بشه؟")) return;
  tracks = tracks.filter(x => x.id !== id);
  try { await saveTracks("Delete track: " + t.title); renderList(); }
  catch(e){ msg($("#listMsg"), "حذف نشد: " + e.message, false); loadTracks().catch(()=>{}); }
}

$("#previewBtn").onclick = () => {
  const v = $("#f-streamUrl").value.trim();
  if(!v){ msg($("#formMsg"), "اول لینک پخش رو وارد کن.", false); return; }
  const d = driveConvert(v);
  const a = $("#previewAudio");
  a.hidden = false; a.src = d ? d.direct : v;
  a.play().catch(() => msg($("#formMsg"), "پخش آزمایشی شروع نشد؛ لینک رو چک کن.", false));
};
$("#adminSearch").addEventListener("input", renderList);
$("#statusFilter").addEventListener("change", renderList);

async function login(){
  clearMsg($("#loginMsg"));
  if(!token){ msg($("#loginMsg"), "توکن رو وارد کن.", false); return; }
  $("#loginBtn").disabled = true;
  try {
    const repo = await gh(`/repos/${REPO}`);
    if(!repo.permissions || !repo.permissions.push)
      throw new Error("این توکن دسترسی نوشتن روی مخزن open-media نداره.");
    localStorage.setItem("om-token", token);
    await loadTracks();
    $("#loginPanel").hidden = true;
    $("#dash").hidden = false;
    resetForm();
  } catch(e){
    msg($("#loginMsg"), "ورود انجام نشد: " + e.message, false);
  } finally { $("#loginBtn").disabled = false; }
}
$("#loginBtn").onclick = () => { token = $("#token").value.trim(); login(); };
$("#logoutBtn").onclick = () => {
  localStorage.removeItem("om-token"); token = "";
  $("#dash").hidden = true; $("#loginPanel").hidden = false; $("#token").value = "";
};
if(token){ $("#token").value = token; login(); }
