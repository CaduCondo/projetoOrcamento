p='template.html'; s=open(p,encoding='utf-8').read()
def rep(a,b):
    global s
    assert s.count(a)==1,(a[:80],s.count(a)); s=s.replace(a,b)
rep("<script>/*CHARTJS*/</script>","<!--FBSDK-->\n<script>/*CHARTJS*/</script>")
rep("const LEGACY='orcamento-app-v1';","const FBCFG=/*FIREBASE*/null;\nconst LEGACY='orcamento-app-v1';")
core=open('cloud_core.js',encoding='utf-8').read()
rep("/* ---------- CONTAS LOCAIS ---------- */",core+"\n/* ---------- CONTAS LOCAIS ---------- */")
rep("let tt;function save(){try{","let tt;function save(){if(CLOUD){clearTimeout(saveTimer);saveTimer=setTimeout(cloudFlush,700);status('Salvando…');return}try{")
rep("function logout(){try{","function logout(){if(CLOUD){cloudFlush().then(()=>fbAuth.signOut());return}try{")
rep("async function doLogin(){const e=lem.value","async function doLogin(){if(CLOUD)return doCloudLogin();const e=lem.value")
a=s.index("function vLogin(){"); b=s.index("async function doLogin(){")
s=s[:a]+open('cloud_login.js',encoding='utf-8').read()+s[b:]
rep("<p class=\"hint\">Seus dados ficam guardados neste navegador, na sua conta. Baixe um backup de vez em quando.</p>",
    "<p class=\"hint\">${CLOUD?'Seus dados ficam salvos na sua conta online. Mesmo assim, baixe um backup de vez em quando.':'Seus dados ficam guardados neste navegador, na sua conta. Baixe um backup de vez em quando.'}</p>")
rep("(function(){let e=null;try{","""(function(){if(CLOUD){document.getElementById('app').innerHTML='<p class="hint" style="padding:60px 0;text-align:center">Carregando…</p>';
  fbAuth.onAuthStateChanged(u=>{if(u){if(!S||uid!==u.uid)cloudStart(u)}else{uid=null;user=null;S=null;render()}});return}
  let e=null;try{""")
open(p,'w',encoding='utf-8').write(s); print('ok')
