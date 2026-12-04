/* Feedback (#97): a pessoa escreve um texto no menu do perfil e ele chega ao dono do app (coleção "feedback", só o administrador lê).
   Aqui só as regras, sem tela: validar o texto, montar o que é enviado e o limite contra spam.
   O texto é guardado como TEXTO PURO: quem mostra na tela usa esc() (nunca vira HTML). */
const FEEDBACK_MAX=2000,FEEDBACK_POR_HORA=5;
/* devolve '' se pode enviar, ou a frase que explica o que falta */
function feedbackProblema(texto){const t=String(texto??'').trim();
  if(!t)return 'Escreva sua mensagem antes de enviar.';
  if(t.length>FEEDBACK_MAX)return `A mensagem pode ter até ${FEEDBACK_MAX.toLocaleString('pt-BR')} caracteres (a sua tem ${t.length.toLocaleString('pt-BR')}).`;
  return ''}
/* o documento enviado (uid e e-mail entram no backend, a partir do login: ninguém escolhe em nome de quem envia) */
const montarFeedback=({texto,nome='',tela='',env='',agente='',quando=new Date()})=>({quando:quando.toISOString(),texto:String(texto??'').trim(),
  nome:String(nome??'').trim().slice(0,100),tela:String(tela??'').slice(0,20),env:String(env??''),agente:String(agente??'').slice(0,200)});
/* no máximo 5 envios na última hora (envios = horários em milissegundos) */
const feedbackLiberado=(envios,agora=Date.now())=>envios.filter(t=>agora-t<3600_000).length<FEEDBACK_POR_HORA;
