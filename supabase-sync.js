const recoveryLinkRequested=location.hash.includes('type=recovery')||new URLSearchParams(location.search).get('recovery')==='1';
const supabaseClient=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
window.remoteEnabled=true;

async function initializeRemoteData(){
  const {data:row,error}=await supabaseClient.from("league_state").select("data").eq("id","main").single();
  if(error){console.error("No se pudieron cargar los datos online",error);return}
  if(row?.data&&Object.keys(row.data).length){localStorage.setItem(STORAGE_KEY,JSON.stringify(row.data));data=loadData();data.clubs.forEach((club,index)=>{if(!club.crest&&DEFAULT_CRESTS[index])club.crest=DEFAULT_CRESTS[index]});render();navigate(location.hash.slice(1)||"inicio")}
}
async function remoteLogin(password){
  const {data:authData,error}=await supabaseClient.auth.signInWithPassword({email:ADMIN_EMAIL,password});
  if(error)throw error;
  return authData.user;
}
async function remoteSignup(password){
  const {data:authData,error}=await supabaseClient.auth.signUp({email:ADMIN_EMAIL,password,options:{emailRedirectTo:location.origin+location.pathname}});
  if(error)throw error;
  return authData;
}
function adminRecoveryUrl(){return new URL("admin-app/?recovery=1",location.origin+location.pathname).href}
async function remoteRecoverPassword(){
  const {error}=await supabaseClient.auth.resetPasswordForEmail(ADMIN_EMAIL,{redirectTo:adminRecoveryUrl()});
  if(error)throw error;
}
async function remoteSave(nextData=data){
  let {data:sessionData,error:sessionError}=await supabaseClient.auth.getSession();
  if(sessionError)throw sessionError;
  if(!sessionData.session)throw new Error("La sesión ha caducado. Cierra el panel y vuelve a entrar como administrador.");
  const expiresSoon=(sessionData.session.expires_at||0)*1000-Date.now()<60000;
  if(expiresSoon){
    const {data:refreshed,error:refreshError}=await supabaseClient.auth.refreshSession();
    if(refreshError)throw new Error("No se pudo renovar la sesión. Vuelve a entrar como administrador.");
    sessionData=refreshed;
  }
  const payload={data:nextData,updated_at:new Date().toISOString(),updated_by:sessionData.session.user.id};
  const {data:saved,error}=await supabaseClient.from("league_state").update(payload).eq("id","main").select("id").maybeSingle();
  if(error)throw new Error(`No se pudo publicar: ${error.message}`);
  if(!saved){
    const {error:insertError}=await supabaseClient.from("league_state").insert({id:"main",...payload});
    if(insertError)throw new Error(`No se pudo crear el espacio de publicación: ${insertError.message}`);
  }
}
async function uploadLeagueAsset(file,folder){
  const safeName=file.name.toLowerCase().replace(/[^a-z0-9._-]+/g,"-");
  const path=`${folder}/${Date.now()}-${safeName}`;
  const {error}=await supabaseClient.storage.from("league-assets").upload(path,file,{cacheControl:"3600",upsert:false});
  if(error)throw error;
  return supabaseClient.storage.from("league-assets").getPublicUrl(path).data.publicUrl;
}
async function remoteChangePassword(password){const {error}=await supabaseClient.auth.updateUser({password});if(error)throw error}

document.getElementById("createAdminAccount").addEventListener("click",async()=>{
  const password=document.getElementById("password").value;
  const errorBox=document.getElementById("loginError");
  if(password.length<8){errorBox.textContent="Elige una contraseña de al menos 8 caracteres.";return}
  try{const result=await remoteSignup(password);if(result.user&&!result.user.identities?.length)throw new Error("La cuenta ya existe. Entra con tu contraseña o usa «He olvidado mi contraseña».");errorBox.style.color="#25823a";errorBox.textContent="Cuenta creada. Revisa tu correo y confirma el enlace antes de entrar."}catch(error){errorBox.style.color="";errorBox.textContent=error.message}
});

document.getElementById("recoverAdminPassword").addEventListener("click",async()=>{
  const errorBox=document.getElementById("loginError");
  try{await remoteRecoverPassword();errorBox.style.color="#25823a";errorBox.textContent="Te hemos enviado un correo. Abre el enlace para entrar y elegir una contraseña nueva."}catch(error){errorBox.style.color="";errorBox.textContent=error.message}
});

supabaseClient.auth.getSession().then(({data:sessionData})=>{if(!sessionData.session)return;if(recoveryLinkRequested){location.replace(adminRecoveryUrl());return}window.enterAdmin?.()});
supabaseClient.auth.onAuthStateChange((event,session)=>{
  if(session&&event==="PASSWORD_RECOVERY"){setTimeout(()=>location.replace(adminRecoveryUrl()),0);return}
  if(session&&event==="SIGNED_IN")setTimeout(()=>recoveryLinkRequested?location.replace(adminRecoveryUrl()):window.enterAdmin?.(),0)
});

initializeRemoteData();
