/* Firebase SIMULADO (compat) só para testar a lógica do app. Persiste em localStorage ('mockfb'). */
(function(){
  const load=()=>{try{return JSON.parse(localStorage.getItem('mockfb')||'{}')}catch{return{}}};
  const db=load(); db.docs??={}; db.users??={}; db.cur??=null;
  const persist=()=>localStorage.setItem('mockfb',JSON.stringify(db));
  window.__mock={db,log:[]};
  let cb=null;
  const auth={
    onAuthStateChanged(f){cb=f;setTimeout(()=>f(db.cur?{uid:db.cur.uid,email:db.cur.email}:null),20)},
    async createUserWithEmailAndPassword(e,p){if(db.users[e]){throw{code:'auth/email-already-in-use'}}if(p.length<6)throw{code:'auth/weak-password'};
      const u={uid:'u'+Object.keys(db.users).length+1,email:e,pw:p};db.users[e]=u;db.cur={uid:u.uid,email:e};persist();setTimeout(()=>cb({uid:u.uid,email:e}),10)},
    async signInWithEmailAndPassword(e,p){const u=db.users[e];if(!u||u.pw!==p)throw{code:'auth/invalid-credential'};db.cur={uid:u.uid,email:e};persist();setTimeout(()=>cb({uid:u.uid,email:e}),10)},
    async signOut(){db.cur=null;persist();setTimeout(()=>cb(null),10)},
    async sendPasswordResetEmail(e){window.__mock.log.push('reset:'+e)}
  };
  const ref=path=>({
    path,collection:n=>ref(path+'/'+n),doc:n=>ref(path+'/'+n),
    async get(){ // doc ou coleção
      if(path.split('/').length%2===0){const d=db.docs[path];return{exists:d!==undefined,id:path.split('/').pop(),data:()=>d}}
      const ds=Object.keys(db.docs).filter(k=>k.startsWith(path+'/')&&k.split('/').length===path.split('/').length+1);
      return{forEach:f=>ds.forEach(k=>f({id:k.split('/').pop(),data:()=>db.docs[k]}))}}
  });
  const fs={collection:n=>ref(n),batch(){const ops=[];return{
    set:(r,d)=>ops.push(['s',r.path,d]),delete:r=>ops.push(['d',r.path]),
    async commit(){if(window.__mock.fail)throw{code:'unavailable'};for(const o of ops){if(o[0]==='s')db.docs[o[1]]=JSON.parse(JSON.stringify(o[2]));else delete db.docs[o[1]]}window.__mock.commits=(window.__mock.commits||0)+1;window.__mock.lastOps=ops.map(o=>o[0]+':'+o[1]);persist()}}}};
  window.firebase={initializeApp(){},auth:()=>auth,firestore:()=>fs};
})();
