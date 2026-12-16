p='template.html'; s=open(p,encoding='utf-8').read()
def rep(a,b):
    global s
    assert s.count(a)==1,(a[:70],s.count(a)); s=s.replace(a,b)
rep("up=loginMode==='up';\n  return `<form","up=loginMode==='up',rs=loginMode==='reset',hasSeed=!!SEED;\n  return `<form")
rep("<div class=\"sub\">${up?'Criar conta':'Entrar'}</div>","<div class=\"sub\">${up?'Criar conta':rs?'Definir nova senha':'Entrar'}</div>")
rep("<label>Senha<input type=\"password\" id=\"lpw\"","<label>${rs?'Nova senha':'Senha'}<input type=\"password\" id=\"lpw\"")
rep("autocomplete=\"${up?'new-password':'current-password'}\"></label>","autocomplete=\"${up||rs?'new-password':'current-password'}\"></label>")
rep("${up?`<label>Confirmar senha","${up||rs?`<label>Confirmar senha")
rep("${up&&first?`<label class","${up&&first&&(hasSeed||localStorage.getItem(LEGACY))?`<label class")
rep("<button class=\"btn\">${up?'Criar conta':'Entrar'}</button>","<button class=\"btn\">${up?'Criar conta':rs?'Salvar nova senha e entrar':'Entrar'}</button>")
rep("<p class=\"sub\" style=\"margin-top:14px\">${up?'Já tem conta? <a data-lm=\"in\">Entrar</a>':'Primeira vez? <a data-lm=\"up\">Criar conta</a>'}</p>\n  <p class=\"sub\">Contas ficam só neste navegador e não têm recuperação de senha. Faça backup em Ajustes.</p></form>`}",
"<p class=\"sub\" style=\"margin-top:14px\">${up||rs?'<a data-lm=\"in\">Voltar para entrar</a>':'Primeira vez? <a data-lm=\"up\">Criar conta</a> · <a data-lm=\"reset\">Esqueci minha senha</a>'}</p>\n  <p class=\"sub\">${rs?'A nova senha vale para a conta deste e-mail <b>neste navegador</b> e os dados são mantidos. Atenção: como não há servidor, isto não é uma proteção forte — qualquer pessoa com acesso a este navegador pode redefinir.':'Contas ficam só neste navegador. Faça backup em Ajustes.'}</p></form>`}")
rep("  else{const u=us[e];if(!u||await hashPw(p,u.salt)!==u.hash)return err('E-mail ou senha incorretos.')}",
"""  else if(loginMode==='reset'){if(!us[e])return err('Não existe conta com este e-mail neste navegador.');if(p!==lpw2.value)return err('As senhas não conferem.');
    const salt=b64e(crypto.getRandomValues(new Uint8Array(16)));us[e]={salt,hash:await hashPw(p,salt)};setUsers(us)}
  else{const u=us[e];if(!u||await hashPw(p,u.salt)!==u.hash)return err('E-mail ou senha incorretos.')}""")
# mensagem quando o e-mail não tem conta (facilita descobrir o problema)
rep("return err('E-mail ou senha incorretos.')}","return err(u?'Senha incorreta.':'Não existe conta com este e-mail neste navegador.')}")
# SEED opcional
rep("mig(st||structuredClone(SEED))","mig(st||(SEED?structuredClone(SEED):blank()))")
open(p,'w',encoding='utf-8').write(s); print('ok')
