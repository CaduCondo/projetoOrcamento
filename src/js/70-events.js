/* Eventos da tela: um ouvinte por tipo de evento, que reconhece o botão/campo pelos atributos data-* */

/* ---- ações usadas pelos eventos ---- */
const hideTip=()=>{tip.style.display='none'};
async function addYear(){const def=Math.max(...S.anos)+1,t=await askText('Adicionar outro ano','Qual ano deseja adicionar?',String(def));
  if(t==null)return;const v=parseInt(t);
  if(!(v>=1990&&v<=2100))return avisar('Digite um ano entre 1990 e 2100.');
  if(!S.anos.includes(v)){S.anos.push(v);S.anos.sort((a,b)=>a-b);save()}selY=v;selM=0;render()}
async function confirmDeleteCat(id){const c=catById(id),nl=catStats()[id]?.n||0;
  if(await confirmAsync(nl?`Excluir “${c.nome}” e os ${nl} lançamentos dela (em todos os anos)? Para juntar com outra categoria, use Mesclar.`:`Excluir “${c.nome}”?`,'Excluir','Cancelar','Excluir categoria')){deleteCat(id);save();render()}}
function exportBackup(){download(`orcamento-backup-${new Date().toISOString().slice(0,10)}.json`,JSON.stringify(S,null,1),'application/json')}
function exportCsv(){download(`meu-orcamento-${new Date().toISOString().slice(0,10)}.csv`,csvFileText(S),'text/csv;charset=utf-8')}
/* as 3 escolhas ao carregar um arquivo (CSV do app ou backup .json) */
const OPCOES_CARREGAR=[{id:'substituir',label:'Substituir todos os meus dados pelos do arquivo',cls:''},{id:'juntar',label:'Juntar: os anos do arquivo substituem os mesmos anos daqui',cls:'sec'},{id:'',label:'Cancelar',cls:'dan'}];
/* "Substituir": os dados do arquivo viram os dados da conta (e, se for arquivo no aparelho, o arquivo passa a valer como sincronizado) */
function substituirTudoPor(estado,mensagem){S=estado;initSelection();if(backend.store instanceof DeviceStore)backend.store.fileSynced=true;save();render();snackbar(mensagem)}
/* carrega um CSV do Meu Orçamento: substitui tudo ou junta os anos do arquivo */
async function importCsvFile(file,input){
  try{const{state}=csvToState(await file.text());
    const ch=await askChoice({titulo:'Carregar este arquivo',texto:`<p>O arquivo tem lançamentos de <b>${state.anos.join(', ')}</b>.</p>`,
      opcoes:OPCOES_CARREGAR});
    if(ch==='substituir')substituirTudoPor(state,'Arquivo carregado.')
    else if(ch==='juntar'){applyImport({anos:state.anos,saldoIni:state.saldoIni,cats:state.cats,data:state.data});save();render();snackbar('Anos do arquivo juntados aos seus dados.')}
  }catch(e){await avisar(e.message)}finally{input.value=''}}
async function mergeImport(o){const clash=importClashYears(o);
  if(clash.length&&!await confirmAsync(`Os anos ${clash.join(', ')} já têm lançamentos e serão SUBSTITUÍDOS pelos do arquivo. Continuar?`,'Substituir','Cancelar','Substituir anos'))return;
  applyImport(o);save();render();snackbar(`Importado: anos ${o.anos.join(', ')}.`)}
/* backup (.json) ou arquivo de anos anteriores: substituir tudo ou juntar os anos do arquivo */
async function importJsonFile(file,input){
  try{let o;try{o=JSON.parse(await file.text())}catch{o=null}
    if(!o||!o.cats||!o.data)return avisar('Este arquivo .json não é um backup do Meu Orçamento.');
    const anos=o.anos||[...new Set(Object.keys(o.data).map(k=>parseKey(k).y))].sort(),clash=importClashYears({...o,anos});
    const ch=await askChoice({titulo:'Carregar este backup',texto:`<p>O arquivo tem dados de <b>${anos.join(', ')||'—'}</b>.</p>${clash.length?`<p class="hint">Se juntar: ${clash.join(', ')} já têm lançamentos aqui e serão substituídos pelos do arquivo.</p>`:''}`,
      opcoes:OPCOES_CARREGAR});
    if(ch==='substituir')substituirTudoPor(mig(o),'Backup carregado.')
    else if(ch==='juntar'){applyImport({anos,saldoIni:o.saldoIni||{},cats:o.cats,data:o.data});save();render();snackbar('Anos do arquivo juntados aos seus dados.')}
  }finally{if(input)input.value=''}}

/* ---- menu e cabeçalho ---- */
document.getElementById('nav').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b){tab=b.dataset.tab;render()}});
/* menu da foto/nome: abre e fecha; fecha também ao tocar fora, com Esc e ao escolher uma opção */
function fecharMenuUsuario(devolverFoco){const l=document.querySelector('.umenu-list'),b=document.querySelector('[data-umenu]');
  if(!l||l.hidden)return;l.hidden=true;if(b){b.setAttribute('aria-expanded','false');if(devolverFoco)b.focus()}}
document.getElementById('hr').addEventListener('click',e=>{
  const um=e.target.closest('[data-umenu]');
  if(um){const l=document.querySelector('.umenu-list'),abrir=l.hidden;l.hidden=!abrir;um.setAttribute('aria-expanded',String(abrir));if(abrir)l.querySelector('button')?.focus();return}
  const item=e.target.closest('.umenu-list button');if(item)fecharMenuUsuario(false);
  const tb=e.target.closest('[data-tab]');if(tb){tab=tb.dataset.tab;render();return}
  if(e.target.closest('[data-help]')){Tour.end();Tour.start(tab)}
  else if(e.target.closest('[data-logout]'))logout();
  else if(e.target.closest('[data-addyear]'))addYear()});
document.addEventListener('click',e=>{if(!e.target.closest('.umenu'))fecharMenuUsuario(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape')fecharMenuUsuario(true)});
document.getElementById('hr').addEventListener('change',e=>{if(e.target.id==='ysel'){selY=+e.target.value;render()}});

/* ---- busca de categorias (Ajustes) e escolha no combobox ---- */
document.addEventListener('input',e=>{if(e.target.id==='cq'){catUI.q=e.target.value;catUI.lim=40;renderCatList()}});
document.addEventListener('cbpick',e=>{const{id,cid}=e.detail;
  if(id==='cs'){catSel=cid;render()}
  else if(id==='mg')MergeDialog.picked(cid)});

/* ---- arrastar linhas da tela Mês para reordenar ----
   Uma classe guarda o estado do arrasto (qual categoria está sendo arrastada) em vez de uma variável solta no arquivo. */
class ArrastarLinhas{
  constructor(raiz){this.id=null;this.raiz=raiz;
    raiz.addEventListener('dragstart',e=>this.comecar(e));raiz.addEventListener('dragover',e=>this.passar(e));
    raiz.addEventListener('drop',e=>this.soltar(e));raiz.addEventListener('dragend',()=>this.terminar())}
  linha(e){return e.target.closest?.('tr[data-cat]')}
  comecar(e){const r=this.linha(e);if(!r)return;this.id=r.dataset.cat;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',this.id);r.classList.add('dragging');hideTip()}
  /* só aceita soltar em linha do mesmo grupo (receita com receita, despesa com despesa) */
  passar(e){const r=this.linha(e);if(!r||!this.id||catById(this.id).tipo!==r.dataset.tipo)return;
    e.preventDefault();this.raiz.querySelectorAll('.over').forEach(x=>x.classList.remove('over'));r.classList.add('over')}
  soltar(e){const r=this.linha(e);if(!r||!this.id||r.dataset.cat===this.id)return;e.preventDefault();
    /* arrastar numa tabela ordenada: a ordem que está na tela vira a ordem manual e a linha muda de lugar dentro do seu grupo */
    const tipo=catById(this.id).tipo,ids=[...r.closest('table').querySelectorAll(`tr[data-cat][data-tipo="${tipo}"]`)].map(x=>x.dataset.cat);
    const de=ids.indexOf(this.id),para=ids.indexOf(r.dataset.cat);ids.splice(de,1);ids.splice(para,0,this.id);      // para baixo cai depois da linha alvo; para cima, antes
    applyOrder(tipo,ids);mesSort[tipo].col='manual';mesSort[tipo].dir=1;this.id=null;save();render()}
  terminar(){this.id=null;this.raiz.querySelectorAll('.dragging,.over').forEach(x=>x.classList.remove('dragging','over'))}}
new ArrastarLinhas(app);

/* ---- ordenar: clicar no título da coluna alterna crescente → decrescente → (volta ao padrão) ---- */
/* Categorias (Ajustes): "uso" e "n" começam do maior para o menor; as outras colunas do menor para o maior */
function alternarOrdemCategorias(col){const primeira=col==='uso'||col==='n'?-1:1;
  if(catUI.col!==col){catUI.col=col;catUI.dir=primeira}else if(catUI.dir===primeira)catUI.dir=-catUI.dir;else{catUI.col='uso';catUI.dir=-1}
  renderCatList()}
/* Tela Mês: crescente → decrescente → ordem manual */
function alternarOrdemMes(tipo,col){const o=mesSort[tipo];
  if(o.col!==col){o.col=col;o.dir=1}else if(o.dir===1)o.dir=-1;else{o.col='manual';o.dir=1}
  render()}

/* ---- cliques ---- */
/* ações dos botões da tela (cada uma recebe o botão clicado) */
const abrirCelula=b=>{const{c,y,m}=parseKey(b.dataset.open);hideTip();openCell(c,y,m)};
const acrescentarLinha=b=>{S[b.dataset.la].push({nome:'Novo item',valor:0});save();render()};          // Patrimônio: "＋ Adicionar"
const removerLinha=b=>{const[k,i]=b.dataset.ld.split('|');S[k].splice(+i,1);save();render()};               // Patrimônio: "✕"
const mudarFiltroCategorias=b=>{const[k,v]=b.dataset.cf.split('|');catUI[k]=v;catUI.lim=40;render()};
const mostrarMaisCategorias=()=>{catUI.lim+=40;renderCatList()};
const marcarErroResolvido=b=>backend.deleteError(b.dataset.errdel).then(fillErrors).catch(e=>avisar(e.message));
async function apagarTodosOsErros(){
  if(!await confirmAsync('Apagar todos os registros de erro?','Apagar tudo','Cancelar','Apagar registros'))return;
  try{const l=await backend.listErrors();await Promise.all(l.map(e=>backend.deleteError(e.id)));await fillErrors()}catch(e){avisar(e.message)}}

/* Quem responde a cada clique: [seletor, ação]. Vale o PRIMEIRO seletor que casar com o clique (a ordem importa). */
const CLIQUES=[
  ['[data-lm]',b=>{loginMode=b.dataset.lm;render()}],
  ['[data-modo]',b=>{modo=b.dataset.modo;render()}],
  ['[data-m]',b=>{selM=+b.dataset.m;render()}],
  ['[data-open]',abrirCelula],
  ['[data-la]',acrescentarLinha],
  ['[data-ld]',removerLinha],
  ['[data-cf]',mudarFiltroCategorias],
  ['[data-cmore]',mostrarMaisCategorias],
  ['[data-cmerge]',b=>MergeDialog.open(b.dataset.cmerge)],
  ['[data-newcat]',b=>CategoryDialog.openNew(b.dataset.newcat)],
  ['[data-csort]',b=>alternarOrdemCategorias(b.dataset.csort)],
  ['[data-sort]',b=>alternarOrdemMes(...b.dataset.sort.split('|'))],
  ['[data-import]',()=>ImportDialog.open()],
  ['[data-bank]',()=>BankDialog.open()],
  ['[data-reset]',zerarDados],
  ['[data-wipecloud]',apagarMeusDadosNuvem],
  ['[data-errdel]',marcarErroResolvido],
  ['[data-errclear]',apagarTodosOsErros],
  ['[data-fbdel]',marcarFeedbackLido],
  ['[data-usecat]',b=>UseCategoryDialog.open(b.dataset.usecat)],
  ['[data-cedit]',b=>CategoryDialog.openEdit(b.dataset.cedit)],
  ['[data-cdel]',b=>confirmDeleteCat(b.dataset.cdel)]];
app.addEventListener('click',e=>{const t=e.target;
  for(const[seletor,acao]of CLIQUES){const b=t.closest(seletor);if(b){acao(b);return}}
  if(t.id==='bk')exportBackup();else if(t.id==='csv')exportCsv()});

/* ---- formulários ---- */
app.addEventListener('submit',e=>{e.preventDefault();
  if(e.target.id==='lf')doLogin();
  });

/* ---- campos alterados ---- */
app.addEventListener('change',e=>{const t=e.target,d=t.dataset;
  if(t.id==='per'){period=t.value;render()}
  else if(t.id==='si'){if(t.value.trim()==='')delete S.saldoIni[selY];else S.saldoIni[selY]=parseV(t.value);save()}
  else if(d.ln){const[k,i]=d.ln.split('|');S[k][i].nome=t.value;save()}
  else if(d.lv){const[k,i]=d.lv.split('|');S[k][i].valor=parseV(t.value);save();render()}
  });
/* o título das colunas (Mês e Categorias) também ordena pelo teclado */
app.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches?.('th[data-sort],[data-csort]')){e.preventDefault();e.target.click()}});

/* só fora da produção: volta a conta ao começo (digitar APAGAR evita clique sem querer) */
async function zerarDados(){if(ENV==='prod'||readOnly)return;
  const v=await askText('Zerar todos os dados?','Isto apaga tudo desta conta de teste. Digite APAGAR para confirmar','');
  if(v!=='APAGAR')return v&&avisar('Nada foi apagado: era preciso digitar APAGAR.');
  S=blank();initSelection();save();render();snackbar('Dados zerados. A conta voltou ao começo.')}

/* Quem guarda na NUVEM pode apagar tudo o que é dele no banco (vale também em produção; quem usa arquivo no aparelho não precisa).
   Três cuidados: oferece o backup antes, exige digitar APAGAR e só mexe nos dados da própria conta (as regras do banco também impedem o resto). */
async function apagarMeusDadosNuvem(){
  if(readOnly||!backend.isCloud||!(backend.store instanceof FirestoreStore))return;
  const ch=await askChoice({titulo:'Apagar todos os seus dados da nuvem?',texto:'<p>Isto apaga <b>todos</b> os seus lançamentos, categorias e automações do banco. Não dá para desfazer.</p><p>Quer baixar um backup antes?</p>',
    opcoes:[{id:'bk',label:'⬇ Baixar backup e continuar',cls:''},{id:'seguir',label:'Continuar sem baixar',cls:'sec'},{id:'',label:'Cancelar',cls:'dan'}]});
  if(!ch)return;
  if(ch==='bk')exportBackup();
  const v=await askText('Confirmar: apagar tudo?','Digite APAGAR para confirmar','');
  if(v!=='APAGAR')return v&&avisar('Nada foi apagado: era preciso digitar APAGAR.');
  try{await backend.flush();await backend.store.deleteAll()}
  catch(e){return avisar('Não consegui apagar agora ('+(e.code||e.message)+'). Seus dados continuam como estavam.')}
  S=blank();initSelection();save();await backend.flush();render();
  snackbar('Pronto! Seus dados foram apagados da nuvem. O app voltou ao começo.')}
