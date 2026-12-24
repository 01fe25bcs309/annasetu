const STEPS=["Available","Requested","Accepted","Picked up","Delivered"];
let db={donors:[],ngos:[],listings:[]};
const tok={d:"",n:""};
try{tok.d=localStorage.getItem("as-d")||"";tok.n=localStorage.getItem("as-n")||""}catch(e){}
function setTok(k,v){tok[k]=v;try{v?localStorage.setItem("as-"+k,v):localStorage.removeItem("as-"+k)}catch(e){}}
async function api(method,path,body){
  try{
    const r=await fetch("/api"+path,{method,headers:{"Content-Type":"application/json","X-Donor-Token":tok.d,"X-Ngo-Token":tok.n},body:body?JSON.stringify(body):undefined});
    const j=await r.json().catch(()=>({}));
    if(!r.ok){toast(j.error||"Something went wrong.");return null}
    return j;
  }catch(e){toast("Cannot reach the server.");return null}
}
async function refresh(){
  const s=await api("GET","/state");
  if(s){db=s;if(!s.donor&&tok.d)setTok("d","");if(!s.me&&tok.n)setTok("n","")}
  renderAll();
}
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const donorOf=id=>db.donors.find(d=>d.id===id)||{name:"Unknown",area:"",type:""};
function toast(m){const t=$("#toast");t.textContent=m;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2400)}
function fmt(ts){return new Date(ts).toLocaleString([], {day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})}

const isOpen=l=>l.status===0&&l.expires>Date.now();
const mapLink=a=>`<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}" target="_blank" rel="noopener">📍 View on map</a>`;
const tel=p=>`<a href="tel:${esc(String(p).replace(/[^0-9+]/g,""))}">${esc(p)}</a>`;
function renderStats(){
  const done=db.listings.filter(l=>l.status===4);
  const meals=done.reduce((a,l)=>a+l.meals,0);
  
  $("#s-meals").textContent=meals.toLocaleString();
  $("#stats").innerHTML=[[done.length,"donations completed"],[db.donors.length,"registered donors"],[db.ngos.length,"registered NGOs"],[db.listings.filter(isOpen).length,"listings open now"]]
    .map(x=>`<div class="stat"><b>${x[0]}</b><span>${x[1]}</span></div>`).join("");
}
let reqId=null;
function renderList(){
  const t=$("#f-type").value,q=$("#f-q").value.toLowerCase();
  const rows=db.listings.filter(isOpen).filter(l=>{const d=donorOf(l.donor);
    return (!t||d.type===t)&&(!q||(l.food+d.area+d.name).toLowerCase().includes(q))});
  $("#list").innerHTML=rows.length?rows.map(l=>{const d=donorOf(l.donor);const soon=l.expires-Date.now()<2*3600000;
    return `<article class="card"><h3>${esc(l.food)}</h3><p class="meta"><b>${l.meals} meals</b> from ${esc(d.name)}</p>
    <p class="meta">${esc(d.area)}</p><p class="meta">${mapLink(d.area)}</p><p class="meta"><span class="tag ${soon?"warn":""}">Use before ${fmt(l.expires)}</span></p>
    <p><button class="sm" data-req="${l.id}">Request pickup</button> ${d.phone?`<a class="btn" style="display:inline-block;padding:6px 12px;font-size:14px;background:transparent;color:var(--g);border:1.5px solid var(--g)" href="tel:${esc(String(d.phone).replace(/[^0-9+]/g,""))}">📞 Call donor</a><span class="meta" style="display:block">${esc(d.phone)}</span>`:""}</p></article>`}).join("")
    :`<div class="empty" style="grid-column:1/-1">No food matches right now. Donors can add listings on the Donate page.</div>`;
}
function renderTrack(){
  $("#record").innerHTML=db.listings.filter(l=>l.status===4).reverse().map(l=>`<tr>${[l.food,l.meals,donorOf(l.donor).name,l.org||"Not recorded"].map(v=>`<td style="padding:8px 12px 8px 0;border-top:1px solid var(--line)">${esc(v)}</td>`).join("")}</tr>`).join("")||`<tr><td colspan="4">No deliveries yet.</td></tr>`;
  const rows=[...db.listings].reverse().filter(l=>view==="donor"?mineD(l):view==="ngo"?mineN(l):true);
  $("#track-list").innerHTML=rows.length?rows.map(l=>{const d=donorOf(l.donor);
    const can=l.status===1?mineD(l):l.status>1&&l.status<4&&mineN(l);
    let act=can?`<button class="sm" data-adv="${l.id}">${l.status===1?"Accept request":"Mark as "+STEPS[l.status+1].toLowerCase()}</button> `:l.status>0&&l.status<4?`<span class="meta">Waiting for the ${l.status===1?"donor":"NGO"} to update.</span> `:"";
    if(l.status===0&&mineD(l))act+=`<button class="sm alt" data-edit="${l.id}">Edit</button> <button class="sm alt" data-del="${l.id}">Delete</button>`;
    if((l.status===1||l.status===2)&&mineN(l))act+=`<button class="sm alt" data-cancel="${l.id}">Cancel request</button>`;
    return `<article class="card"><h3>${esc(l.food)}</h3>
    <p class="meta">${l.meals} meals · ${esc(d.name)}</p>
    <p class="meta">${esc(d.area)}</p><p class="meta">${mapLink(d.area)}</p>${d.phone?`<p class="meta">Donor phone: ${tel(d.phone)}</p>`:""}
    ${l.org?`<p class="meta"><b>${l.status===4?"Received by":"Receiver"}: ${esc(l.org)}</b></p><p class="meta">Pickup ${typeof l.time==="number"?fmt(l.time):esc(l.time)}</p><p class="meta">NGO phone: ${tel(l.phone)}</p>`:""}
    <div class="steps" aria-hidden="true">${STEPS.map((s,i)=>`<i class="${i<=l.status?"d":""}"></i>`).join("")}</div>
    <p class="meta"><span class="tag ${l.status===0&&!isOpen(l)?"warn":""}">${l.status===0&&!isOpen(l)?"Expired":STEPS[l.status]}</span></p>
    <p>${l.status===0?`<span class="meta">${isOpen(l)?"Waiting for an NGO to request it.":"Not requested before its use-before time."}</span> `:""}${act}</p></article>`}).join("")
    :`<div class="empty" style="grid-column:1/-1">Nothing to show here yet. Log in to see your own donations or requests.</div>`;
}
function renderDonors(){
  const me=db.donors.find(d=>d.id===db.donor);
  $("#dme").hidden=!me;$("#dlogin-form").hidden=!!me;
  $("#dme-name").textContent=me?"Logged in as "+me.name:"";
  $("#dwho").textContent=me?"Donor: "+me.name:"Log in or register to post food.";
}
$("#dlogout").onclick=async()=>{await api("POST","/logout",{role:"d"});setTok("d","");stopEdit();refresh()};
$("#dlogin-form").onsubmit=async e=>{e.preventDefault();const f=e.target;
  const r=await api("POST","/donors/login",Object.fromEntries(new FormData(f)));if(!r)return;
  setTok("d",r.token);f.reset();await refresh();toast("Logged in as "+r.name)};
function renderAll(){renderStats();renderList();renderTrack();renderDonors();
  const me=db.ngos.find(n=>n.id===db.me);
  $("#me").hidden=!me;$("#login-form").hidden=!!me;
  $("#me-name").textContent=me?"Logged in as "+me.name:"";
  $("#who").textContent=me?"Receiver: "+me.name:"";
  const n=db.listings.filter(l=>l.status===1&&mineD(l)).length;
  $('nav a[data-v="track"]').textContent="Track donations"+(n?" ("+n+" new)":"");remind();profile()}
const digits=p=>String(p).replace(/\D/g,"");
$("#logout").onclick=async()=>{await api("POST","/logout",{role:"n"});setTok("n","");$("#reqbox").hidden=true;refresh()};
$("#login-form").onsubmit=async e=>{e.preventDefault();const f=e.target;
  const r=await api("POST","/ngos/login",Object.fromEntries(new FormData(f)));if(!r)return;
  setTok("n",r.token);f.reset();await refresh();toast("Logged in as "+r.name);location.hash="#food"};
$("#ngo-form").onsubmit=async e=>{e.preventDefault();const f=e.target;
  const r=await api("POST","/ngos/register",Object.fromEntries(new FormData(f)));if(!r)return;
  setTok("n",r.token);f.reset();await refresh();toast("NGO registered. You can now request food.");location.hash="#food"};

function route(){
  const v=(location.hash||"#home").slice(1);const view=["home","food","donate","track","about","help","ngo"].includes(v)?v:"home";
  ["home","food","donate","track","about","help","ngo"].forEach(n=>{$("#v-"+n).hidden=n!==view});
  document.querySelectorAll("nav a").forEach(a=>a.classList.toggle("on",a.dataset.v===view));
  renderAll();
}
window.addEventListener("hashchange",route);

$("#f-type").onchange=renderList;$("#f-q").oninput=renderList;
$("#list").addEventListener("click",e=>{const b=e.target.closest("[data-req]");if(!b)return;
  if(!db.ngos.some(n=>n.id===db.me)){toast("Log in as an NGO to request food.");location.hash="#ngo";return}
  reqId=+b.dataset.req;const l=db.listings.find(x=>x.id===reqId);
  $("#req-title").textContent="Request: "+l.food+" (pick up before "+fmt(l.expires)+")";
  const local=t=>new Date(t-new Date(t).getTimezoneOffset()*60000).toISOString().slice(0,16);
  const qty=$("#req-form").meals;qty.max=l.meals;qty.value=l.meals;
  const pick=$("#req-form").time;pick.min=local(Date.now());pick.max=local(l.expires);
  pick.value=local(Math.max(Date.now()+60000,Math.min(Date.now()+30*60000,l.expires-60000)));$("#reqbox").hidden=false;$("#reqbox").scrollIntoView({behavior:"smooth"});$("#req-form").time.focus()});
$("#req-cancel").onclick=()=>{$("#reqbox").hidden=true;reqId=null};
$("#req-form").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),form=e.target;
  const l=db.listings.find(x=>x.id===reqId);if(!l)return;
  if(!isOpen(l)){toast("This food is no longer available.");$("#reqbox").hidden=true;refresh();return}
  if(!db.ngos.some(n=>n.id===db.me)){toast("Log in as an NGO first.");return}
  const at=new Date(f.get("time")).getTime();
  if(!(at>Date.now()&&at<=l.expires)){toast("Choose a pickup time between now and "+fmt(l.expires)+".");return}
  const k=+f.get("meals");
  if(!(Number.isInteger(k)&&k>=1&&k<=l.meals)){toast("Choose between 1 and "+l.meals+" meals.");return}
  const r=await api("POST","/listings/"+reqId+"/request",{meals:k,time:at});
  if(!r){refresh();return}
  form.reset();$("#reqbox").hidden=true;await refresh();toast("Request sent. Track it under Track donations.")};
let view="all",editId=null;
const mineD=l=>!!db.donor&&l.donor===db.donor;
const mineN=l=>{const m=db.ngos.find(n=>n.id===db.me);return !!m&&(l.ngo?l.ngo===m.id:l.org===m.name)};
function stopEdit(){editId=null;const f=$("#food-form");f.reset();f.querySelector("[type=submit]").textContent="Post food";$("#edit-cancel").hidden=true}
$("#edit-cancel").onclick=stopEdit;
$("#views").onclick=e=>{const b=e.target.closest("[data-f]");if(!b)return;view=b.dataset.f;
  document.querySelectorAll("#views button").forEach(x=>x.classList.toggle("alt",x!==b));renderTrack()};
$("#track-list").addEventListener("click",async e=>{const b=e.target.closest("button");if(!b)return;
  const d=b.dataset,l=db.listings.find(x=>x.id===+(d.adv||d.cancel||d.del||d.edit));if(!l)return;
  if(d.adv){const r=await api("POST","/listings/"+l.id+"/advance");await refresh();if(r)toast("Status: "+STEPS[r.status])}
  else if(d.cancel){const r=await api("POST","/listings/"+l.id+"/cancel");await refresh();if(r)toast("Request cancelled.")}
  else if(d.del){if(!b.dataset.sure){b.dataset.sure=1;b.textContent="Confirm delete";return}
    const r=await api("DELETE","/listings/"+l.id);if(editId===l.id)stopEdit();await refresh();if(r)toast("Listing deleted.")}
  else if(d.edit){editId=l.id;const f=$("#food-form");location.hash="#donate";
    f.food.value=l.food;f.meals.value=l.meals;f.expires.value=new Date(l.expires-new Date(l.expires).getTimezoneOffset()*60000).toISOString().slice(0,16);
    f.querySelector("[type=submit]").textContent="Save changes";$("#edit-cancel").hidden=false}});
$("#donor-form").onsubmit=async e=>{e.preventDefault();const f=e.target;
  const r=await api("POST","/donors/register",Object.fromEntries(new FormData(f)));if(!r)return;
  setTok("d",r.token);f.reset();await refresh();toast("Donor registered. You can now list food.")};
$("#food-form").onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));
  if(!db.donors.some(d=>d.id===db.donor)){toast("Log in as a donor first.");return}
  const exp=new Date(f.expires).getTime();
  if(exp<=Date.now()){toast("Choose a use-before time in the future.");return}
  const body={food:f.food.trim(),meals:+f.meals,expires:exp},editing=editId;
  const r=editing?await api("PUT","/listings/"+editing,body):await api("POST","/listings",body);
  if(!r)return;
  stopEdit();await refresh();toast(editing?"Listing updated.":"Food posted.");location.hash="#food"};

function remind(){
  const html=db.listings.filter(l=>l.status>0&&l.status<4&&mineN(l)).map(l=>{
    const min=typeof l.time==="number"?Math.round((l.time-Date.now())/60000):null;
    const when=min===null?"":min<0?" Pickup time has passed.":min<=60?" Only "+min+" minutes left.":"";
    const msg=l.status===3?"Please mark "+l.food+" as delivered once it is served.":"Pick up "+l.food+" from "+donorOf(l.donor).name+(min===null?"":" by "+fmt(l.time))+"."+when+(l.status===1?" Waiting for the donor to accept.":"");
    return `<p class="card" style="margin:12px 0 0;border-left:6px solid var(--y)">🔔 <b>Reminder:</b> ${esc(msg)} <a href="#track" style="color:var(--g)">View</a></p>`}).join("");
  if($("#remind").dataset.html!==html){$("#remind").dataset.html=html;$("#remind").innerHTML=html}
}
function profile(){
  const d=db.donors.find(x=>x.id===db.donor),n=db.ngos.find(x=>x.id===db.me);
  const rows=a=>a.map(r=>`<p class="meta">${r[0]}: <b>${esc(r[1]||"Not added")}</b></p>`).join("");
  const sum=a=>a.reduce((t,l)=>t+l.meals,0);
  let html="";
  if(d){const all=db.listings.filter(mineD);html+=`<h3>${esc(d.name)}</h3><p><span class="tag">Donor</span></p>`+rows([["Type",d.type],["Phone",d.phone],["Address",d.area],["Listings posted",String(all.length)],["Meals delivered",String(sum(all.filter(l=>l.status===4)))]])+`<p><button type="button" class="sm alt" data-out="#dlogout">Log out donor</button></p>`}
  if(n){const all=db.listings.filter(mineN);html+=`<h3>${esc(n.name)}</h3><p><span class="tag">Receiver (NGO)</span></p>`+rows([["Contact person",n.person],["Phone",n.phone],["Address",n.area],["People served daily",n.people],["Requests made",String(all.length)],["Meals received",String(sum(all.filter(l=>l.status===4)))]])+`<p><button type="button" class="sm alt" data-out="#logout">Log out NGO</button></p>`}
  $("#avatar").textContent=d||n?(n||d).name.charAt(0).toUpperCase():"👤";
  $("#prof-body").innerHTML=html?html+`<p><button type="button" class="sm" data-save>⬇ Download my details</button></p>`:`<p>You are not logged in.</p><p class="meta"><a href="#donate">Donor login</a></p><p class="meta"><a href="#ngo">NGO login</a></p>`;
}
function saveProfile(){
  const data=[...$("#prof-body").querySelectorAll("h3,p")].filter(x=>!x.querySelector("button")).map(x=>x.textContent).join("\n");
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([data],{type:"text/plain"}));a.download="annasetu-profile.txt";a.click();
}
$("#prof-body").onclick=e=>{if(e.target.closest("[data-save]")){saveProfile();return}const b=e.target.closest("[data-out]");if(b)$(b.dataset.out).click();else if(e.target.closest("a"))$("#prof").open=false};
setInterval(()=>remind(),30000);
refresh().then(route);
setInterval(refresh,20000);
