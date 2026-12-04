/* Feedback (#97): menu do perfil → "💬 Feedback" abre uma janela para a pessoa escrever o que achou.
   O texto vai para a coleção "feedback" (só o administrador lê, ver firestore.rules) e aparece em Ajustes → "Feedback recebido".
   Regras da janela (RN-46): texto vazio não envia; erro de envio NÃO apaga o texto; a confirmação aparece DENTRO da janela
   (o aviso de rodapé ficaria atrás da janela modal); no máximo 5 envios por hora neste aparelho. */
class FeedbackDialog{
  constructor(dlg){this.dlg=dlg;this.enviando=false;
    dlg.addEventListener('click',e=>{if(e.target.closest('[data-fb="enviar"]'))this.enviar();else if(e.target.closest('[data-fb="fechar"]'))dlg.close()});
    dlg.addEventListener('input',e=>{if(e.target.id==='fbtx')this.contar()})}
  /* horários dos últimos envios neste aparelho (sobrevive a recarregar a página; se o navegador bloquear, vale só nesta aba) */
  get envios(){try{return JSON.parse(localStorage.getItem('orc-fb-envios')||'[]')}catch{return this._envios||[]}}
  set envios(l){this._envios=l;try{localStorage.setItem('orc-fb-envios',JSON.stringify(l))}catch{}}
  abrir(texto=''){
    this.dlg.innerHTML=`<div class="dh"><div><h3>💬 Feedback</h3><div class="sub">Conte o que achou, o que está faltando ou o que deu errado. Sua mensagem vai direto para o responsável pelo app.</div></div></div>
     <div class="db"><label class="f" for="fbtx">Sua mensagem</label>
      <textarea id="fbtx" rows="6" maxlength="${FEEDBACK_MAX}" placeholder="Escreva aqui…">${esc(texto)}</textarea>
      <div class="sub fbconta" id="fbconta" aria-live="polite"></div>
      <p class="err" id="fbmsg" role="alert"></p></div>
     <div class="df"><button type="button" class="btn" data-fb="enviar">Enviar</button><button type="button" class="btn sec" data-fb="fechar">Cancelar</button></div>`;
    this.dlg.showModal();this.contar();el("fbtx").focus()}
  contar(){const t=el('fbtx'),c=el('fbconta');if(t&&c)c.textContent=`${t.value.length.toLocaleString('pt-BR')} de ${FEEDBACK_MAX.toLocaleString('pt-BR')} caracteres`}
  erro(msg){const m=el('fbmsg');if(m)m.textContent=msg;el('fbtx')?.focus()}
  async enviar(){if(this.enviando)return;const tx=el('fbtx');if(!tx)return;
    const problema=feedbackProblema(tx.value);if(problema)return this.erro(problema);
    const agora=Date.now();
    if(!feedbackLiberado(this.envios,agora))return this.erro(`Você já mandou ${FEEDBACK_POR_HORA} mensagens na última hora. Obrigado! Tente de novo mais tarde.`);
    this.enviando=true;const bt=this.dlg.querySelector('[data-fb="enviar"]');bt.disabled=true;bt.textContent='Enviando…';
    try{const p=myProfile();
      await backend.sendFeedback(montarFeedback({texto:tx.value,nome:p?.nome||'',tela:typeof tab==='string'?tab:'',env:ENV,agente:navigator.userAgent||''}));
      this.envios=[...this.envios.filter(t=>agora-t<3600_000),agora];
      this.dlg.innerHTML=`<div class="dh"><h3>💬 Feedback</h3></div><div class="db"><p class="fbok" role="status">✅ Obrigado! Recebemos seu feedback.</p></div>
       <div class="df"><button type="button" class="btn" data-fb="fechar">Fechar</button></div>`;
      this.dlg.querySelector('[data-fb="fechar"]').focus()}
    catch(e){bt.disabled=false;bt.textContent='Enviar';
      this.erro('Não consegui enviar agora (sem internet?). Sua mensagem continua aqui: tente de novo em instantes.');ErrorLog.report('feedback',e?.code||e?.message||String(e))}
    finally{this.enviando=false}}
}
const feedbackDialog=new FeedbackDialog(el('dlgfb'));
document.addEventListener('click',e=>{if(e.target.closest('[data-feedback]'))feedbackDialog.abrir()});

/* Ajustes → "Feedback recebido" (só o administrador; no modo local, o próprio dono): quem mandou, quando, de qual tela e o texto */
async function fillFeedback(){const box=el('fbl');if(!box)return;let l;
  try{l=await backend.listFeedback()}catch(e){box.innerHTML=`<p class="err">Não consegui ler o feedback (${esc(e?.code||e?.message||'erro')}). Publique as regras novas do banco (PASSO-A-PASSO, seção 2).</p>`;return}
  if(!l.length){box.innerHTML='<p class="hint">Nenhum feedback novo.</p>';return}
  box.innerHTML=`<span class="sub">${l.length} mensagem(ns), da mais nova para a mais antiga</span>
   <div class="errlist">${l.map(f=>`<div class="erow fbrow"><div class="erow-h"><b>${esc(f.nome||f.email||'')}</b><span class="sub">${f.nome&&f.email?esc(f.email)+' · ':''}${esc(new Date(f.quando).toLocaleString('pt-BR'))}${f.tela?' · tela '+esc(f.tela):''}${f.env&&f.env!=='prod'?' · '+esc(f.env):''}</span>
     <button type="button" class="btn sec sm" data-fbdel="${esc(f.id)}" title="Marcar como lido (apaga a mensagem)">✓ Lido</button></div>
     <div class="fbtexto">${esc(f.texto)}</div></div>`).join('')}</div>`}
const marcarFeedbackLido=b=>backend.deleteFeedback(b.dataset.fbdel).then(fillFeedback).catch(e=>avisar(e.message));
