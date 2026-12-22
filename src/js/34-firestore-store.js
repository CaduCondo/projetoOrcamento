/* Armazém "NA NUVEM": lançamentos no Firestore (users/{uid}/meta/main e users/{uid}/years/{ano}).
   Só o administrador (e a própria pessoa) lê; as regras do banco impedem qualquer outra pessoa. */
class FirestoreStore {
  constructor(db,uid){this.db=db;this.uid=uid;this.snap={meta:'',years:{}}}
  userDoc(){return this.db.collection('users').doc(this.uid)}

  /* lê tudo; devolve o estado ou null se esta pessoa ainda não tem dados na nuvem.
     raw = o texto exatamente como está no banco: serve para saber, na hora de gravar, se OUTRO aparelho mexeu enquanto isso. */
  async read(){
    const base=this.userDoc(),[m,ys]=await Promise.all([base.collection('meta').doc('main').get(),base.collection('years').get()]);
    if(!m.exists){this.snap={meta:'',years:{}};this.raw={meta:'',years:{}};return null}
    const yj={};ys.forEach(d=>yj[d.id]=d.data().json);
    this.raw={meta:m.data().json,years:{...yj}};
    const st=deserializeState(m.data().json,yj);this.snap=serializeState(st);return st}

  /* grava só os documentos que mudaram, DENTRO de uma transação: se o banco já não está como lemos (outro aparelho gravou),
     nada é gravado e dá o erro 'remoto-mudou' — quem chamou lê, mescla por registro (mesclar) e grava de novo.
     Devolve quantos documentos mudaram (0 = nada a fazer). */
  async write(state){
    const base=this.userDoc(),cur=serializeState(state),raw=this.raw||{meta:'',years:{}},ops=[];
    if(cur.meta!==this.snap.meta)ops.push({ref:base.collection('meta').doc('main'),json:cur.meta,visto:raw.meta||''});
    for(const y of Object.keys(cur.years))if(this.snap.years[y]!==cur.years[y])ops.push({ref:base.collection('years').doc(y),json:cur.years[y],visto:raw.years[y]||''});
    for(const y of Object.keys(this.snap.years))if(!(y in cur.years))ops.push({ref:base.collection('years').doc(y),json:null,visto:raw.years[y]||''});
    if(!ops.length)return 0;
    await this.db.runTransaction(async tx=>{
      for(const o of ops){const d=await tx.get(o.ref);if((d.exists?d.data().json:'')!==o.visto){const e=new Error('Outro aparelho gravou antes');e.code='remoto-mudou';throw e}}
      for(const o of ops){if(o.json===null)tx.delete(o.ref);else tx.set(o.ref,{json:o.json})}});
    this.snap=cur;this.raw={meta:cur.meta,years:{...cur.years}};return ops.length}

  /* apaga TODOS os dados desta pessoa na nuvem (usado quando ela muda para "só no aparelho" e pede para apagar) */
  async deleteAll(){
    const base=this.userDoc(),ys=await base.collection('years').get(),batch=this.db.batch();
    ys.forEach(d=>batch.delete(base.collection('years').doc(d.id)));batch.delete(base.collection('meta').doc('main'));batch.delete(base.collection('config').doc('banco'));
    await batch.commit();this.snap={meta:'',years:{}};this.raw={meta:'',years:{}}}
}
