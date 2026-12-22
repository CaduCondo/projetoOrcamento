/* Backend NUVEM: login e cadastro (perfil) no Firebase; os lançamentos vão para o armazém escolhido pela pessoa:
   FirestoreStore (banco de dados) ou DeviceStore (arquivo no aparelho — nunca toca no banco).
   Grava com pequena espera (debounce) para agrupar edições. */
const AUTHMSG={'auth/password-does-not-meet-requirements':'A senha não atende às regras de segurança: use maiúscula, minúscula, números e um caractere especial (mínimo 6).','auth/email-already-in-use':'Este e-mail já tem conta.','auth/weak-password':'Senha fraca: use ao menos 6 caracteres.','auth/invalid-email':'E-mail inválido.',
  'auth/invalid-credential':'E-mail ou senha incorretos.','auth/wrong-password':'E-mail ou senha incorretos.','auth/user-not-found':'E-mail ou senha incorretos.',
  'auth/too-many-requests':'Muitas tentativas. Aguarde um pouco e tente de novo.','auth/network-request-failed':'Sem conexão com a internet.'};
const PWDMSG={'auth/password-does-not-meet-requirements':'A senha não atende às regras de segurança: use maiúscula, minúscula, números e um caractere especial (mínimo 6).','auth/wrong-password':'A senha atual está incorreta.','auth/invalid-credential':'A senha atual está incorreta.','auth/weak-password':'Senha fraca: use ao menos 6 caracteres.',
  'auth/requires-recent-login':'Por segurança, saia, entre de novo e tente outra vez.','auth/too-many-requests':'Muitas tentativas. Aguarde um pouco e tente de novo.','auth/network-request-failed':'Sem conexão com a internet.'};

class CloudBackend {
  constructor(){firebase.initializeApp(FBCFG);
    /* App Check: prova ao Firebase que quem chama é o NOSSO site (scripts de fora são recusados). Liga quando a chave do reCAPTCHA v3 estiver em src/config. */
    if(FBCFG.appCheckKey&&firebase.appCheck)try{firebase.appCheck().activate(FBCFG.appCheckKey,true)}catch(e){console.error('App Check:',e)}
    this.auth=firebase.auth();this.db=firebase.firestore();/*EMULADOR*/
    this.uid=null;this.store=null;this.timer=null;this.chain=Promise.resolve()}

  /* ---- textos e comportamentos que as telas consultam ---- */
  get isCloud(){return true}
  get showRemember(){return false}
  get resetNeedsPassword(){return false}
  get resetTitle(){return 'Redefinir senha'}
  get resetButton(){return 'Enviar link por e-mail'}
  get isAdmin(){return !!this.admin}
  get storageChoice(){return true}                       // a tela de perfil oferece a escolha nuvem × aparelho
  get backupHint(){return storesInCloud(profile||defaultProfile())?'Seus dados ficam salvos na sua conta online E numa cópia neste aparelho (se a internet cair, o app continua e envia depois). Mesmo assim, baixe um backup de vez em quando.':'Seus dados ficam só neste aparelho (arquivo CSV). Baixe o arquivo de vez em quando e guarde uma cópia.'}
  loginNote(){return 'Seu cadastro fica salvo na sua conta. Onde guardar seus lançamentos (nuvem ou só no aparelho) você escolhe no seu perfil.'}
  canImportLegacy(){return false}

  /* ---- perfil (cadastro) ---- */
  profileDoc(uid){return this.db.collection('profiles').doc(uid||this.uid)}
  async loadProfile(){const d=await this.profileDoc().get();return d.exists?d.data():null}
  async saveProfile(p){await this.profileDoc().set({...p,email:user})}
  async changePassword(atual,nova){const u=this.auth.currentUser;
    try{await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email,atual));await u.updatePassword(nova)}
    catch(e){throw new Error(PWDMSG[e.code]||'Erro: '+(e.code||e.message))}}

  /* ---- administrador (somente leitura; quem é admin é definido no banco, à mão) ---- */
  async checkAdmin(){try{return (await this.db.collection('admins').doc(this.uid).get()).exists}catch{return false}}
  /* ---- registro de erros: vai para "errors" no banco; só o administrador lê e apaga (regras do banco) ---- */
  get canSeeErrors(){return this.isAdmin}
  get autoReportErrors(){return storesInCloud(profile||defaultProfile())}     // quem guarda só no aparelho decide se quer avisar (botão)
  async logError(doc){if(!this.uid)return;await this.db.collection('errors').doc('e'+Date.now().toString(36)+Math.random().toString(36).slice(2,8)).set({...doc,uid:this.uid,email:user})}
  async listErrors(){const r=await this.db.collection('errors').get(),o=[];r.forEach(d=>o.push({id:d.id,...d.data()}));return o.sort((a,b)=>String(b.quando).localeCompare(String(a.quando))).slice(0,300)}
  async deleteError(id){await this.db.collection('errors').doc(id).delete()}
  /* ---- feedback (#97): vai para "feedback" no banco em nome de quem está logado; só o administrador lê e apaga ---- */
  get canSeeFeedback(){return this.isAdmin}
  async sendFeedback(doc){if(!this.uid)throw new Error('Entre na sua conta para enviar.');await this.db.collection('feedback').doc('f'+Date.now().toString(36)+Math.random().toString(36).slice(2,8)).set({...doc,uid:this.uid,email:user})}
  async listFeedback(){const r=await this.db.collection('feedback').get(),o=[];r.forEach(d=>o.push({id:d.id,...d.data()}));return o.sort((a,b)=>String(b.quando).localeCompare(String(a.quando))).slice(0,300)}
  async deleteFeedback(id){await this.db.collection('feedback').doc(id).delete()}
  async listProfiles(){const r=await this.db.collection('profiles').get(),o=[];r.forEach(d=>o.push({uid:d.id,...d.data()}));return o}

  /* ---- escolher o armazém conforme o perfil ---- */
  makeStore(){return storesInCloud(profile)?new FirestoreStore(this.db,this.uid):new DeviceStore(this.uid)}

  /* ---- gravação ---- */
  save(){clearTimeout(this.timer);this.timer=setTimeout(()=>this.flush(),700);status('Salvando…')}
  flush(){clearTimeout(this.timer);this.timer=null;if(!this.uid||!S||!this.store||readOnly)return this.chain;this.chain=this.chain.then(()=>this.write());return this.chain}
  async write(){if(!this.uid||!S||!this.store||readOnly)return;const store=this.store;     // nunca grava enquanto o administrador só olha os dados de outra pessoa
    status('Salvando…');
    if(store instanceof FirestoreStore)return this.gravarNuvemEAparelho();
    try{const r=await store.write(S);
      if(store instanceof DeviceStore){
        if(r.arquivo==='ok'||r.arquivo==='sem-arquivo'){status(r.arquivo==='ok'?'Salvo no arquivo ✓':'Salvo neste aparelho ✓');if(r.arquivo==='ok')noticeClear('arquivo')}
        else{status('Salvo neste aparelho ✓ (arquivo não atualizado)');setNotice(r.arquivo==='permissao'?'permissao':r.arquivo==='nao-lido'?'arquivo-nao-lido':'arquivo-erro')}
        if(!r.copia)status('Não consegui salvar neste aparelho — baixe o CSV agora',true)}
      else status('Salvo ✓')
    }catch(e){console.error(e);status('Erro ao salvar — verifique a conexão',true);if(e?.code!=='unavailable')ErrorLog.report('salvar',e?.code||e?.message||String(e))}}

  /* ---- nuvem E aparelho (regra do dono, 22/12/2026) ----
     1) carimba o que mudou e grava na cópia deste aparelho (sempre, mesmo sem internet);
     2) envia ao banco; se não der (sem internet), fica "pendente" e sobe sozinho quando a internet voltar ou na próxima abertura;
     3) se outro aparelho gravou no meio tempo, junta item por item (mesclar) em vez de sobrescrever. */
  async gravarNuvemEAparelho(){
    carimbar(S,this.base,agoraServidor());this.base=structuredClone(S);
    if(!this.espelho.write(S,true,this.desde))status('Não consegui salvar neste aparelho — baixe um backup agora',true);
    this.pendente=true;return this.enviar()}
  async enviar(){
    if(!this.pendente||!this.store||!(this.store instanceof FirestoreStore))return;
    if(typeof navigator!=='undefined'&&navigator.onLine===false){this.marcarPendente();return}
    try{await this.store.write(S);this.enviado()}
    catch(e){
      if(e?.code==='remoto-mudou'){try{await this.sincronizar();return}catch(e2){e=e2}}
      console.error(e);this.marcarPendente();
      if(e?.code!=='unavailable'&&e?.code!=='remoto-mudou'&&!/network|offline|timeout/i.test(e?.message||''))ErrorLog.report('salvar',e?.code||e?.message||String(e))}}
  marcarPendente(){status('Salvo neste aparelho ✓ — falta enviar à nuvem');setNotice('pendente')}
  enviado(){this.pendente=false;this.desde=agoraServidor();this.espelho.write(S,false,this.desde);noticeClear('pendente');status('Salvo ✓')}
  /* lê o banco, junta com o que está aqui (item por item) e grava o resultado nos dois lugares */
  async sincronizar(){
    if(!this.store||!(this.store instanceof FirestoreStore)||readOnly||!S)return;
    const remoto=await this.store.read();
    if(remoto){garantirIds(remoto,true);const antes=JSON.stringify(S),r=mesclar(S,remoto,{desde:this.desde,agora:agoraServidor()});
      S=r.estado;this.base=structuredClone(S);
      if(r.novos.length)setNotice('conflito',String(r.novos.length));
      this.espelho.write(S,true,this.desde);this.pendente=true;
      if(JSON.stringify(S)!==antes)render()}
    else this.pendente=true;
    await this.store.write(S);this.enviado()}
  /* uma coisa de cada vez falando com o banco (duas transações no mesmo documento se atropelam) */
  naFila(fn){const r=this.chain.then(fn);this.chain=r.catch(()=>{});return r}
  async medirRelogio(){try{const t0=Date.now(),r=await fetch(location.href.split('#')[0],{method:'HEAD',cache:'no-store'}),t1=Date.now();ajustarRelogio(r.headers.get('date'),t0,t1)}catch{}}
  /* a internet voltou ou a pessoa voltou para o app: manda o que está na fila e traz o que mudou em outros aparelhos */
  async voltou(){if(!this.uid||!S||readOnly||!(this.store instanceof FirestoreStore)||this.sincronizando)return;
    if(document.querySelector('dialog[open]'))return;       // não troca os dados debaixo de uma janela aberta
    if(!this.pendente&&Date.now()-(this.ultimaSync||0)<30000)return;       // voltou rápido: não precisa ler o banco de novo
    this.sincronizando=true;try{await this.medirRelogio();await this.naFila(()=>this.sincronizar());this.ultimaSync=Date.now()}catch(e){if(this.pendente)this.marcarPendente()}finally{this.sincronizando=false}}

  /* abre os dados juntando o que está neste aparelho com o que está no banco (nada some). Sem internet, abre o do aparelho. */
  async abrirNuvemEAparelho(){
    this.espelho=new EspelhoLocal(this.uid);this.pendente=false;this.desde=0;
    const guardado=this.espelho.read();let remoto,online=true;
    await this.medirRelogio();
    try{remoto=await Promise.race([this.store.read(),new Promise((_,no)=>setTimeout(()=>no(Object.assign(new Error('timeout'),{code:'unavailable'})),12000))])}
    catch(e){online=false;if(!guardado)throw e}
    if(!online){this.pendente=true;this.desde=guardado.desde||0;setNotice('pendente');return mig(guardado.estado)}
    if(!guardado)return remoto;
    this.desde=guardado.desde||0;
    if(!remoto)return mig(guardado.estado)
    this.espelho.backupUmaVez(JSON.stringify(this.store.raw));
    garantirIds(remoto,true);const r=mesclar(mig(guardado.estado),remoto,{desde:this.desde,agora:agoraServidor()});
    if(r.novos.length)setTimeout(()=>setNotice('conflito',String(r.novos.length)),0);
    return r.estado}

  /* ---- carregar os dados de quem entrou ---- */
  async start(u){this.uid=u.uid;user=u.email;
    try{
      let salvo=null,perfilOk=true;
      try{salvo=await this.loadProfile()}catch(e){perfilOk=false;console.error('perfil:',e);setTimeout(()=>ErrorLog.report('perfil',e?.code||e?.message||String(e)),0)}      // regras do banco desatualizadas? abre mesmo assim e avisa
      const novo=perfilOk&&!salvo;profile=normProfile(salvo);if(novo)profile.criadoEm=new Date().toISOString();
      this.store=this.makeStore();noticeClear();this.admin=await this.checkAdmin();
      let st=null;
      if(this.store instanceof DeviceStore){const r=await this.store.load();st=r.state;noticeFromLoad(r)}
      else st=await this.abrirNuvemEAparelho();
      S=st||blank();
      if(this.store instanceof FirestoreStore){garantirIds(S,true);this.base=structuredClone(S)}
      if(perfilOk){
        if(profilePending(profile,true))profile.lembretes=(profile.lembretes||0)+1;
        if(novo||profilePending(profile,true)){try{await this.saveProfile(profile)}catch(e){perfilOk=false;console.error('perfil:',e)}}}
      if(!perfilOk)setNotice('regras');
      else if(shouldRemind(profile,true)&&!notice)setNotice('perfil');
      loginMode='in';initSelection();render();
      if(this.store instanceof FirestoreStore){this.pendente=true;await this.naFila(()=>this.enviar())}      // 1º acesso, dados antigos (ganham id) ou fila de antes: envia (se nada mudou, não grava nada)
    }catch(e){console.error(e);S=null;
      document.getElementById('app').innerHTML=`<div class="login"><h2>Não foi possível carregar</h2><p class="sub">${esc(e.code||e.message)}</p><p class="sub">Verifique a internet e as regras do Firestore.</p><button class="btn" onclick="location.reload()">Tentar de novo</button> <button class="btn dan" style="margin-top:8px" onclick="backend.auth.signOut()">Sair</button></div>`}}

  /* ---- sessão ---- */
  logout(){if(readOnly)Viewer.reset();this.flush().then(()=>{if(!this.pendente)this.espelho?.clear();return this.auth.signOut()})}      // sem fila: não deixa cópia dos dados no aparelho depois de sair
  boot(){document.getElementById('app').innerHTML='<p class="hint" style="padding:60px 0;text-align:center">Carregando…</p>';
    addEventListener('visibilitychange',()=>{if(document.hidden)this.flush();else this.voltou()});addEventListener('online',()=>this.voltou());addEventListener('pagehide',()=>this.flush());
    this.auth.onAuthStateChanged(u=>{if(u){if(!S||this.uid!==u.uid)this.start(u)}else{this.uid=null;this.store=null;this.admin=false;user=null;S=null;profile=null;readOnly=false;viewing=null;noticeClear();loginMode='in';render()}})}

  /* entrar / criar conta / redefinir senha (lê os campos da tela de login) */
  async login(){const e=el('lem').value.trim().toLowerCase(),p=el('lpw')?.value||'',
      err=(t,ok)=>{const x=el('lerr');x.style.color=ok?'var(--pos)':'';x.textContent=t};
    try{
      if(loginMode==='reset'){await this.auth.sendPasswordResetEmail(e);return err('Se existir uma conta com esse e-mail, enviamos um link para redefinir a senha. Confira também o spam.',true)}
      if(loginMode==='up'){const pb=passwordProblem(p,el('lpw2').value);if(pb)return err(pb);await this.auth.createUserWithEmailAndPassword(e,p)}
      else await this.auth.signInWithEmailAndPassword(e,p)
    }catch(x){err(AUTHMSG[x.code]||'Erro: '+(x.code||x.message))}}
}
