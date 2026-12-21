const recoveryRequested=new URLSearchParams(location.search).get('recovery')==='1'||location.hash.includes('type=recovery')||location.hash==='#seguridad';
const sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const validViews=new Set(['resumen','jornadas','equipos','rankings','copas','contenido','seguridad']);
let state=null, updatedAt=null, dirty=false, deferredInstall=null, currentRanking="thefts";
const stages={preliminary:"Ronda previa",roundOf16:"Octavos",quarterfinals:"Cuartos",semifinals:"Semifinales",final:"Final"};
const esc=s=>String(s??"").replace(/[&<>'"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c]));
const clubName=id=>state?.clubs?.[id]?.name||"Sin equipo";
const clubOptions=(selected,free=false)=>`${free?'<option value="">Agente libre</option>':''}${state.clubs.map((c,i)=>`<option value="${i}" ${Number(selected)===i?'selected':''}>${esc(c.name)}</option>`).join("")}`;
const authMessage=error=>error?.message==="Invalid login credentials"?"La contraseña no es correcta. Si la has olvidado, solicita un nuevo enlace y crea otra desde la pantalla Seguridad.":(error?.message||"No se pudo completar la operación.");

function toast(message,error=false){const el=$("#toast");el.textContent=message;el.className=`toast show${error?' error':''}`;clearTimeout(el.t);el.t=setTimeout(()=>el.className="toast",3200)}
function markDirty(){dirty=true;$("#syncState").textContent="Cambios sin publicar";$("#syncState").classList.remove("online")}
function view(name){name=validViews.has(name)?name:'resumen';$('.view').forEach(x=>x.classList.toggle('active',x.id===`view-${name}`));$('[data-view]').forEach(x=>x.classList.toggle('active',x.dataset.view===name));history.replaceState(null,'',`${location.pathname}${location.search}#${name}`);window.scrollTo({top:0,behavior:'smooth'});renderView(name)}
function renderView(name){if(!state)return;if(name==='resumen')renderSummary();if(name==='jornadas')renderScores();if(name==='equipos')renderTeams();if(name==='rankings')renderRankings();if(name==='copas')renderCup();if(name==='contenido')renderContent()}
function totals(c){const m=c.matchdays||[];c.pointsApertura=m.slice(0,19).reduce((a,b)=>a+(Number(b)||0),0);c.pointsClausura=m.slice(19,38).reduce((a,b)=>a+(Number(b)||0),0);c.pointsGeneral=c.pointsApertura+c.pointsClausura}

async function loadState(targetView){
  const {data,error}=await sb.from('league_state').select('data,updated_at').eq('id','main').single();
  if(error)throw error;state=structuredClone(data.data);updatedAt=data.updated_at;state.homeRankings ||= {thefts:[],expensive:[],points:[]};state.clubs.forEach(totals);dirty=false;
  const requested=targetView||(validViews.has(location.hash.slice(1))?location.hash.slice(1):'resumen');
  $("#syncState").textContent="Conectado";$("#syncState").classList.add("online");$("#logoutButton").hidden=false;view(requested);
}
async function saveState(){
  if(!state)return;$("#saving").hidden=false;
  try{const {data:{session}}=await sb.auth.getSession();if(!session)throw new Error('La sesión ha caducado.');state.clubs.forEach(totals);const now=new Date().toISOString();const {error}=await sb.from('league_state').update({data:state,updated_at:now,updated_by:session.user.id}).eq('id','main');if(error)throw error;updatedAt=now;dirty=false;$("#syncState").textContent="Publicado";$("#syncState").classList.add("online");toast('Cambios publicados en Ronda Final');renderSummary()}catch(e){toast(e.message,true)}finally{$("#saving").hidden=true}
}
function renderSummary(){
  $("#seasonLabel").textContent=`TEMPORADA ${state.season||''}`;const scored=state.clubs.reduce((n,c)=>n+(c.matchdays||[]).filter(x=>Number(x)!==0).length,0);
  $("#metrics").innerHTML=[[state.clubs.length,'Equipos'],[state.clubs.filter(c=>Number(c.division)===1).length,'Primera'],[state.clubs.filter(c=>Number(c.division)===2).length,'Segunda'],[scored,'Puntuaciones']].map(([n,l])=>`<div class="metric"><small>${l.toUpperCase()}</small><b>${n}</b></div>`).join('');
  $("#lastUpdate").textContent=updatedAt?new Date(updatedAt).toLocaleString('es-ES'):'Sin publicaciones';
}
function renderScores(){
  const sel=$("#matchdaySelect");if(!sel.options.length)sel.innerHTML=Array.from({length:38},(_,i)=>`<option value="${i}">Jornada ${i+1} · ${i<19?'Apertura':'Clausura'}</option>`).join('');
  const div=Number($("#matchDivision").value),day=Number(sel.value||0);const list=state.clubs.map((c,id)=>({c,id})).filter(x=>Number(x.c.division)===div).sort((a,b)=>a.c.name.localeCompare(b.c.name,'es'));
  $("#scoreEditor").innerHTML=list.map(({c,id})=>`<div class="score-row"><img src="${esc(c.crest||'../imagenes/liga/ronda_final_crest_512.png')}" alt=""><div><strong>${esc(c.name)}</strong><small>${esc(c.manager||'Sin manager')}</small></div><input inputmode="numeric" type="number" min="-50" max="500" value="${Number(c.matchdays?.[day])||0}" data-score="${id}"></div>`).join('');
  $$('[data-score]').forEach(input=>input.onchange=()=>{const id=Number(input.dataset.score);state.clubs[id].matchdays ||= Array(38).fill(0);state.clubs[id].matchdays[day]=Number(input.value)||0;totals(state.clubs[id]);markDirty()});
}
function renderTeams(){
  const q=$("#teamSearch").value.trim().toLowerCase(),div=$("#teamDivision").value;const list=state.clubs.map((c,id)=>({c,id})).filter(({c})=>(div==='all'||String(c.division)===div)&&`${c.name} ${c.manager}`.toLowerCase().includes(q)).sort((a,b)=>a.c.name.localeCompare(b.c.name,'es'));
  $("#teamEditor").innerHTML=list.map(({c,id})=>`<div class="team-row"><img src="${esc(c.crest||'../imagenes/liga/ronda_final_crest_512.png')}" alt=""><input value="${esc(c.name)}" data-team-name="${id}" aria-label="Equipo"><input class="manager-input" value="${esc(c.manager||'')}" data-team-manager="${id}" placeholder="Manager"><select class="division-select" data-team-division="${id}"><option value="1" ${Number(c.division)===1?'selected':''}>Primera</option><option value="2" ${Number(c.division)===2?'selected':''}>Segunda</option></select><span class="team-id">#${id}</span></div>`).join('');
  $$('[data-team-name]').forEach(x=>x.onchange=()=>{state.clubs[x.dataset.teamName].name=x.value.trim();markDirty()});$$('[data-team-manager]').forEach(x=>x.onchange=()=>{state.clubs[x.dataset.teamManager].manager=x.value.trim();markDirty()});$$('[data-team-division]').forEach(x=>x.onchange=()=>{state.clubs[x.dataset.teamDivision].division=Number(x.value);markDirty();renderTeams()});
}
function renderRankings(){
  const rows=state.homeRankings[currentRanking] ||= [];let html='';
  if(currentRanking==='thefts')html=rows.map((r,i)=>`<div class="ranking-row"><b class="rank-number">${i+1}</b><input value="${esc(r.player)}" data-field="player" data-i="${i}" placeholder="Jugador"><select data-field="originClubId" data-i="${i}">${clubOptions(r.originClubId,true)}</select><select data-field="destinationClubId" data-i="${i}">${clubOptions(r.destinationClubId)}</select><input type="number" inputmode="numeric" value="${Number(r.robberyPrice)||0}" data-field="robberyPrice" data-i="${i}" placeholder="Precio"><button class="delete-row" data-delete="${i}">×</button></div>`).join('');
  if(currentRanking==='expensive')html=rows.map((r,i)=>`<div class="ranking-row expensive"><b class="rank-number">${i+1}</b><input value="${esc(r.player)}" data-field="player" data-i="${i}" placeholder="Jugador"><input type="number" inputmode="numeric" value="${Number(r.originalPrice)||0}" data-field="originalPrice" data-i="${i}" placeholder="Precio original"><input type="number" inputmode="numeric" value="${Number(r.clause)||0}" data-field="clause" data-i="${i}" placeholder="Cláusula"><button class="delete-row" data-delete="${i}">×</button></div>`).join('');
  if(currentRanking==='points')html=rows.map((r,i)=>`<div class="ranking-row points"><b class="rank-number">${i+1}</b><input value="${esc(r.player)}" data-field="player" data-i="${i}" placeholder="Jugador"><input type="number" inputmode="numeric" value="${Number(r.points)||0}" data-field="points" data-i="${i}" placeholder="Puntos"><button class="delete-row" data-delete="${i}">×</button></div>`).join('');
  $("#rankingEditor").innerHTML=html||'<div class="notice">Todavía no hay registros. Pulsa «Añadir registro».</div>';
  $$('[data-field]',$("#rankingEditor")).forEach(x=>x.onchange=()=>{const numeric=['originClubId','destinationClubId','robberyPrice','originalPrice','clause','points'].includes(x.dataset.field);rows[x.dataset.i][x.dataset.field]=numeric&&x.value!==''?Number(x.value):x.value;sortRanking(rows);markDirty();renderRankings()});$$('[data-delete]').forEach(x=>x.onclick=()=>{rows.splice(Number(x.dataset.delete),1);markDirty();renderRankings()});
}
function sortRanking(rows){const key={thefts:'robberyPrice',expensive:'clause',points:'points'}[currentRanking];rows.sort((a,b)=>(Number(b[key])||0)-(Number(a[key])||0))}
function addRanking(){const rows=state.homeRankings[currentRanking];rows.push(currentRanking==='thefts'?{id:crypto.randomUUID(),player:'',originClubId:'',destinationClubId:0,robberyPrice:0}:currentRanking==='expensive'?{id:crypto.randomUUID(),player:'',originalPrice:0,clause:0}:{id:crypto.randomUUID(),player:'',points:0});markDirty();renderRankings()}
function renderCup(){
  const cupKey=$("#cupSelect").value,cup=state.cups?.[cupKey];if(!cup)return;const stageSel=$("#stageSelect"),keys=Object.keys(cup.stages||{});const old=stageSel.value;stageSel.innerHTML=keys.map(k=>`<option value="${k}" ${k===old?'selected':''}>${stages[k]||k}</option>`).join('');const stage=stageSel.value||keys[0],matches=cup.stages[stage]||[];
  $("#cupEditor").innerHTML=matches.map((m,i)=>{const a=m.teams?.[0],b=m.teams?.[1],s=m.scores||[[null,null],[null,null]];return `<div class="cup-match"><span class="cup-team">${esc(clubName(a))}</span><input class="score-a" type="number" value="${s[0]?.[0]??''}" data-cup-score="${i},0,0" placeholder="Ida"><b class="cup-versus">VS</b><input class="score-b" type="number" value="${s[0]?.[1]??''}" data-cup-score="${i},0,1" placeholder="Ida"><span class="cup-team team-b">${esc(clubName(b))}</span><select data-cup-winner="${i}"><option value="">Sin decidir</option><option value="${a}" ${m.winner===a?'selected':''}>${esc(clubName(a))}</option><option value="${b}" ${m.winner===b?'selected':''}>${esc(clubName(b))}</option></select></div>`}).join('')||'<div class="notice">No hay partidos en esta ronda.</div>';
  $$('[data-cup-score]').forEach(x=>x.onchange=()=>{const [i,leg,side]=x.dataset.cupScore.split(',').map(Number);matches[i].scores ||= [[null,null],[null,null]];matches[i].scores[leg][side]=x.value===''?null:Number(x.value);markDirty()});$$('[data-cup-winner]').forEach(x=>x.onchange=()=>{matches[x.dataset.cupWinner].winner=x.value===''?null:Number(x.value);markDirty()});
}
function renderContent(){$("#leagueInput").value=state.league||'';$("#seasonInput").value=state.season||'';$("#welcomeInput").value=state.welcome||''}
function downloadBackup(){const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),data:state},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`ronda-final-${new Date().toISOString().slice(0,10)}.json`;a.click();URL.revokeObjectURL(a.href)}

$$('[data-view]').forEach(x=>x.onclick=e=>{e.preventDefault();view(x.dataset.view)});$$('[data-go]').forEach(x=>x.onclick=()=>view(x.dataset.go));$$('[data-save]').forEach(x=>x.onclick=saveState);$("#matchDivision").onchange=renderScores;$("#matchdaySelect").onchange=renderScores;$("#teamSearch").oninput=renderTeams;$("#teamDivision").onchange=renderTeams;
$$('[data-ranking]').forEach(x=>x.onclick=()=>{$$('[data-ranking]').forEach(b=>b.classList.remove('active'));x.classList.add('active');currentRanking=x.dataset.ranking;renderRankings()});$("#addRankingRow").onclick=addRanking;$("#cupSelect").onchange=renderCup;$("#stageSelect").onchange=renderCup;
['leagueInput','seasonInput','welcomeInput'].forEach(id=>$("#"+id).onchange=e=>{state[{leagueInput:'league',seasonInput:'season',welcomeInput:'welcome'}[id]]=e.target.value;markDirty()});$("#downloadBackup").onclick=downloadBackup;
$("#restoreBackup").onchange=async e=>{try{const json=JSON.parse(await e.target.files[0].text());const candidate=json.data||json;if(!candidate.clubs||!candidate.cups)throw new Error('El archivo no parece una copia válida.');state=candidate;state.clubs.forEach(totals);markDirty();renderView(location.hash.slice(1)||'resumen');toast('Copia cargada. Pulsa publicar para aplicarla.')}catch(err){toast(err.message,true)}e.target.value=''};
$("#loginForm").onsubmit=async e=>{e.preventDefault();$("#loginMessage").textContent='Entrando…';const {error}=await sb.auth.signInWithPassword({email:$("#emailInput").value.trim(),password:$("#passwordInput").value});if(error){$("#loginMessage").textContent=authMessage(error);return}$("#loginScreen").hidden=true;await loadState()};
$("#recoverButton").onclick=async()=>{const recoveryUrl=location.origin+location.pathname+'?recovery=1';const {error}=await sb.auth.resetPasswordForEmail($("#emailInput").value.trim(),{redirectTo:recoveryUrl});$("#loginMessage").textContent=error?authMessage(error):'Correo enviado. Abre el enlace más reciente para crear la nueva contraseña.'};
$("#logoutButton").onclick=async()=>{if(dirty&&!confirm('Hay cambios sin publicar. ¿Salir de todos modos?'))return;await sb.auth.signOut();location.reload()};
$("#changePassword").onclick=async()=>{const a=$("#newPassword").value,b=$("#repeatPassword").value;if(a.length<8||a!==b){$("#passwordMessage").textContent='Las contraseñas deben coincidir y tener al menos 8 caracteres.';return}const {error}=await sb.auth.updateUser({password:a});$("#passwordMessage").textContent=error?authMessage(error):'Contraseña actualizada correctamente. Ya puedes usarla en RF Admin.'};
$("#moreButton").onclick=()=>view('contenido');
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;$("#installButton").hidden=false});$("#installButton").onclick=async()=>{if(deferredInstall){deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$("#installButton").hidden=true}else toast('En iPhone: Compartir → Añadir a pantalla de inicio')};
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
async function openSession(targetView){try{await loadState(targetView);$("#loginScreen").hidden=true}catch(e){$("#loginScreen").hidden=false;$("#loginMessage").textContent=authMessage(e);toast(authMessage(e),true)}}
sb.auth.getSession().then(({data})=>{if(data.session)setTimeout(()=>openSession(recoveryRequested?'seguridad':undefined),0)});
sb.auth.onAuthStateChange((event,session)=>{if(event==='PASSWORD_RECOVERY'&&session)setTimeout(()=>openSession('seguridad'),0)});
