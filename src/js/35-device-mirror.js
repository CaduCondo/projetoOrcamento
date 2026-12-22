/* Cópia espelho NESTE APARELHO dos dados de quem guarda na nuvem (regra 22/12/2026: nuvem E aparelho, não um OU outro).
   Toda gravação vai primeiro para cá (funciona sem internet); depois é enviada ao banco. "pendente" = ainda não chegou ao banco:
   fica guardado mesmo se o app for fechado, e o app envia na próxima abertura ou quando a internet voltar.
   desde = hora (do servidor) da última sincronização bem-sucedida: serve para saber o que mudou nos DOIS lados. */
class EspelhoLocal {
  constructor(uid){this.uid=uid}
  key(){return 'orc-espelho-'+this.uid}
  read(){try{const o=JSON.parse(localStorage.getItem(this.key()));return o&&o.estado?o:null}catch{return null}}
  /* devolve false se o navegador não deixou gravar (sem espaço): quem chama avisa a pessoa */
  write(estado,pendente,desde){try{localStorage.setItem(this.key(),JSON.stringify({estado,pendente:!!pendente,desde:desde||0,at:Date.now()}));return true}catch{return false}}
  /* retrato dos dados da nuvem de antes da 1ª mesclagem, para nunca perder nada (guardado uma vez só) */
  backupUmaVez(texto){const k='orc-antes-sync-'+this.uid;try{if(localStorage.getItem(k)===null)localStorage.setItem(k,texto)}catch{}}
  clear(){try{localStorage.removeItem(this.key())}catch{}}
}
