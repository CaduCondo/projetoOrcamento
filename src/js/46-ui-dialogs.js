/* Janela genérica de escolha (no lugar das janelinhas nativas do navegador: confirm, alert e prompt NUNCA são usadas; há teste que garante isso).
   askChoice({titulo, texto (HTML nosso), opcoes:[{id, label, cls}]}) devolve o id escolhido, ou null se fechou/cancelou. */
const dlg4=el('dlg4');
let choiceResolve=null,choiceCheck=null;
/* validar (opcional): função chamada ao clicar numa opção com chk:true; se devolver um texto, ele aparece na janela e ela NÃO fecha */
function askChoice({titulo,texto,opcoes,validar=null}){
  return new Promise(res=>{choiceResolve=res;choiceCheck=validar;
    texto+=validar?'<div class="err" id="chErr" role="alert"></div>':'';
    dlg4.innerHTML=`<div class="dh"><h3>${esc(titulo)}</h3></div><div class="db"><div class="txt">${texto}</div></div>
      <div class="df stack">${opcoes.map(o=>`<button type="button" class="btn ${o.cls||'sec'}" data-ch="${o.id??''}" ${o.chk?'data-chk="1"':''}>${esc(o.label)}</button>`).join('')}</div>`;
    dlg4.showModal()})}
/* pergunta um texto (ex.: nome de uma categoria). Devolve o texto ou null se cancelou. */
async function askText(titulo,rotulo,valor='',{senha=false,aviso=''}={}){
  const r=await askChoice({titulo,texto:`${aviso?`<p class="err">${esc(aviso)}</p>`:''}<label class="f">${esc(rotulo)}<input id="atx" ${senha?'type="password" autocomplete="off"':'maxlength="60" autocomplete="off"'} value="${senha?'':esc(valor)}"></label>`,opcoes:[{id:'ok',label:'OK',cls:''},{id:'',label:'Cancelar',cls:'dan'}]});
  const v=el('atx')?.value||'';if(senha)dlg4.innerHTML='';                       // senha não fica guardada na tela
  return r==='ok'?(senha?v:v.trim().replace(/\s+/g,' '))||null:null}
/* pergunta sim/não no nosso layout (no lugar de confirm). Devolve true só se a pessoa escolher "sim". */
const confirmAsync=(texto,sim='Sim',nao='Cancelar',titulo='Confirmar')=>askChoice({titulo,texto:`<p>${esc(texto)}</p>`,opcoes:[{id:'sim',label:sim,cls:''},{id:'',label:nao,cls:'dan'}]}).then(r=>r==='sim');
/* aviso no nosso layout (no lugar de alert): só o botão OK. Devolve quando a pessoa fecha. */
const avisar=(texto,titulo='Atenção')=>askChoice({titulo,texto:`<p>${esc(texto)}</p>`,opcoes:[{id:'ok',label:'OK',cls:''}]}).then(()=>{});
dlg4.addEventListener('click',e=>{const b=e.target.closest('[data-ch]');if(!b)return;const id=b.dataset.ch||null;
  if(b.dataset.chk&&choiceCheck){const msg=choiceCheck();if(msg){const er=el('chErr');if(er)er.textContent=msg;return}}
  const r=choiceResolve;choiceResolve=null;dlg4.close();r&&r(id)});
dlg4.addEventListener('close',()=>{if(dlg4.open)return;                /* o evento 'close' chega depois: se já abriu outra pergunta em seguida, ela não pode ser cancelada por ele */
  const r=choiceResolve;choiceResolve=null;r&&r(null)});
