(()=>{
  let deferredInstall=null;
  const installButton=document.getElementById('publicInstall');
  const installNotice=document.getElementById('publicInstallNotice');
  const closeNotice=document.getElementById('publicInstallClose');
  const isStandalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent);

  if('serviceWorker'in navigator)navigator.serviceWorker.register('./public-sw.js');
  if(isStandalone){document.documentElement.classList.add('is-standalone');return}

  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();deferredInstall=event;
    if(installButton)installButton.hidden=false;
    if(installNotice)installNotice.hidden=false;
  });

  if(isIOS&&installNotice&&!sessionStorage.getItem('rf-install-dismissed')){
    installNotice.hidden=false;
    installNotice.querySelector('p').innerHTML='Instala Ronda Final: pulsa <strong>Compartir</strong> y después <strong>Añadir a pantalla de inicio</strong>.';
  }

  installButton?.addEventListener('click',async()=>{
    if(deferredInstall){deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;installButton.hidden=true;installNotice.hidden=true;return}
    if(installNotice)installNotice.hidden=false;
  });
  closeNotice?.addEventListener('click',()=>{installNotice.hidden=true;sessionStorage.setItem('rf-install-dismissed','1')});
  document.querySelectorAll('.public-bottom-nav a').forEach(link=>link.addEventListener('click',()=>{
    document.querySelectorAll('.public-bottom-nav a').forEach(item=>item.classList.remove('active'));link.classList.add('active');
  }));
})();
