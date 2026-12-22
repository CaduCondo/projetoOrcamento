/* Sincronização por REGISTRO (regra do dono, 22/12/2026): os dados ficam no aparelho E na nuvem.
   Quando os dois lados diferem, não se compara o arquivo inteiro: cada lançamento tem um identificador (id) e um carimbo
   de hora da última alteração (m). Vence, item por item, a alteração mais recente. Apagar vira um "registro de exclusão"
   (s.del) para a exclusão também chegar ao outro aparelho. Se o MESMO item mudou nos dois lados desde a última
   sincronização, vence o mais recente, mas o valor que perdeu fica guardado (s.conflitos) e a pessoa é avisada.
   Funções puras (sem tela, sem rede): testadas em tests/sync.test.js. */
const SECOES_SYNC=['cats','anos','saldoIni','saldos','dividas','bens','autos'];
const DIAS_EXCLUSAO=120,MAX_CONFLITOS=30;
const novoIdItem=()=>'i'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
/* conteúdo do lançamento SEM o carimbo (para saber se mudou de verdade) */
const semM=i=>{const{m,...r}=i;return JSON.stringify(r)};
const celulas=s=>Object.entries(s.data||{});

/* id de um lançamento ANTIGO (sem id): sai da célula e da posição, igual em todo aparelho — assim dois aparelhos que
   ainda não tinham id dão o MESMO id ao mesmo lançamento e a junção não duplica nada */
function idLegado(k,pos){let h=2166136261;for(const ch of k+'#'+pos){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)}return 'L'+(h>>>0).toString(36)+pos.toString(36)}
/* dá identificador a todo lançamento que não tem (ou repetido por cópia). Devolve quantos ganharam. Não mexe em valores.
   legado=true: dados que já existiam antes desta regra (id igual em todo aparelho); false: lançamento NOVO (id único). */
function garantirIds(s,legado=false){const vistos=new Set();let n=0;
  for(const[k,c]of celulas(s))(c.items||[]).forEach((i,pos)=>{
    if(!i.id){i.id=legado?idLegado(k,pos):novoIdItem();n++}
    if(!ID_SEGURO.test(String(i.id))||vistos.has(i.id)){i.id=novoIdItem();n++}
    vistos.add(i.id)});
  return n}

/* Carimba o que mudou desde o retrato anterior (base): item novo ou alterado ganha m=agora; item que sumiu vira exclusão;
   seção (categorias, anos, saldos...) alterada ganha carimbo de seção. base=null: só garante os ids. */
function carimbar(s,base,agora){
  garantirIds(s,!base);s.del??={};s.sm??={};
  if(base){
    const antes=new Map();
    for(const[k,c]of celulas(base))for(const i of c.items||[])if(i.id)antes.set(i.id,{k,j:semM(i)});
    const agoraIds=new Set();
    for(const[k,c]of celulas(s))for(const i of c.items||[]){agoraIds.add(i.id);const b=antes.get(i.id);
      if(!b||b.k!==k||b.j!==semM(i))i.m=agora;
      if(s.del[i.id]&&(i.m||0)>=s.del[i.id].m)delete s.del[i.id]}      // voltou a existir (ex.: desfazer)
    for(const[id,b]of antes)if(!agoraIds.has(id))s.del[id]={m:agora,k:b.k};
    for(const sec of SECOES_SYNC)if(JSON.stringify(s[sec]??null)!==JSON.stringify(base[sec]??null))s.sm[sec]=agora}
  const corte=agora-DIAS_EXCLUSAO*864e5;for(const id of Object.keys(s.del))if(s.del[id].m<corte)delete s.del[id];
  return s}

/* Junta dois estados. desde = momento da última sincronização bem-sucedida (para saber o que mudou nos DOIS lados).
   Simétrica: mesclar(a,b) e mesclar(b,a) dão o mesmo resultado. Devolve {estado, novos:[conflitos desta junção]}. */
function mesclar(a,b,opc={}){
  const desde=opc.desde||0,agora=opc.agora||Date.now(),novos=[];
  const indice=s=>{const m=new Map();for(const[k,c]of celulas(s))for(const i of c.items||[])if(i.id)m.set(i.id,{k,i});return m};
  const A=indice(a),B=indice(b),delA=a.del||{},delB=b.del||{},escolhidos=new Map();
  const perdeu=(k,i,id)=>novos.push({id,quando:agora,chave:k,valor:i});
  for(const id of new Set([...A.keys(),...B.keys()])){
    const x=A.get(id),y=B.get(id);
    if(x&&y){
      const sx=x.k+semM(x.i),sy=y.k+semM(y.i);
      if(sx===sy){escolhidos.set(id,(x.i.m||0)>=(y.i.m||0)?x:y);continue}
      const gx=x.i.m||0,gy=y.i.m||0,vx=gx!==gy?gx>gy:sx>sy,venc=vx?x:y,perd=vx?y:x;
      escolhidos.set(id,venc);if(gx>desde&&gy>desde)perdeu(perd.k,perd.i,id)}
    else{const u=x||y,d=(x?delB:delA)[id];
      if(d&&d.m>=(u.i.m||0)){if((u.i.m||0)>desde)perdeu(u.k,u.i,id);continue}   // apagado do outro lado depois da última edição
      escolhidos.set(id,u)}}
  /* lançamentos por célula: primeiro na ordem de a, depois a de b */
  const data={},colocados=new Set(),poe=(k,i)=>{(data[k]??={items:[]}).items.push(i)};
  for(const s of[a,b])for(const[k,c]of celulas(s)){
    data[k]??={...c,items:[]};
    for(const i of c.items||[]){const e=escolhidos.get(i.id);if(e&&e.k===k&&!colocados.has(i.id)){colocados.add(i.id);poe(k,{...e.i})}}}
  for(const[id,e]of escolhidos)if(!colocados.has(id))poe(e.k,{...e.i});
  /* seções: vence a de carimbo mais novo; categorias e anos se somam (para nenhum lançamento ficar sem categoria/ano) */
  const out={...b,...a,data},sm={};
  for(const sec of SECOES_SYNC){
    const ma=(a.sm||{})[sec]||0,mb=(b.sm||{})[sec]||0,ja=JSON.stringify(a[sec]??null),jb=JSON.stringify(b[sec]??null);
    const a_vence=ma!==mb?ma>mb:ja>=jb,venc=a_vence?a:b,perd=a_vence?b:a;
    out[sec]=venc[sec]!==undefined?venc[sec]:perd[sec];sm[sec]=Math.max(ma,mb);
    if(ja!==jb&&ma>desde&&mb>desde&&sec!=='cats'&&sec!=='anos')novos.push({secao:sec,quando:agora,valor:perd[sec]})}
  const cats=[...(out.cats||[])],ids=new Set(cats.map(c=>c.id));
  for(const c of[...(a.cats||[]),...(b.cats||[])])if(!ids.has(c.id)){ids.add(c.id);cats.push(c)}
  out.cats=cats;
  const anos=new Set([...(a.anos||[]),...(b.anos||[])]);for(const k of Object.keys(data)){const y=+k.split('|')[1];if(y)anos.add(y)}
  out.anos=[...anos].sort((p,q)=>p-q);
  /* exclusões: soma; some a que foi "desfeita" por uma edição mais nova */
  const del={};for(const d of[delA,delB])for(const[id,v]of Object.entries(d))if(!del[id]||del[id].m<v.m)del[id]=v;
  for(const id of Object.keys(del)){const e=escolhidos.get(id);if(e&&(e.i.m||0)>del[id].m)delete del[id]}
  out.del=del;out.sm=sm;
  const vistos=new Set(),todos=[...novos,...(a.conflitos||[]),...(b.conflitos||[])].filter(c=>{const k=(c.id||c.secao)+'|'+c.quando;if(vistos.has(k))return false;vistos.add(k);return true});
  out.conflitos=todos.sort((p,q)=>q.quando-p.quando).slice(0,MAX_CONFLITOS);
  return{estado:out,novos}}

/* hora do servidor: diferença (ms) entre o relógio do aparelho e o do servidor; carimbos usam agoraServidor() */
let DIF_RELOGIO=0;
const agoraServidor=()=>Date.now()+DIF_RELOGIO;
function ajustarRelogio(dataServidor,antes,depois){const t=Date.parse(dataServidor);
  if(!Number.isFinite(t))return DIF_RELOGIO;
  DIF_RELOGIO=t+(depois-antes)/2-depois;return DIF_RELOGIO}      // t tem precisão de 1 s; metade do tempo de ida e volta é descontada
