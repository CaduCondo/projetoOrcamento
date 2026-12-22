"""Monta o index.html (arquivo único) a partir de src/.

  python build.py --env local   -> sem Firebase (contas só neste navegador)
  python build.py --env dev     -> Firebase de DESENVOLVIMENTO (faixa "AMBIENTE DE TESTE")
  python build.py --env prod    -> Firebase de PRODUÇÃO
  python build.py --env dev --out dist/dev/index.html

Padrão: --env local --out dist/index.html
"""
import argparse, base64, glob, hashlib, json, os, shutil
from html.parser import HTMLParser

# Versão do Firebase SDK e o SRI (hash de integridade) de cada arquivo ficam em src/config/firebase-sdk.json (gerado por tools/atualizar-sdk.py).
# O navegador só executa o script de fora se o conteúdo bater com o hash: protege o site caso o endereço de fora seja comprometido.
with open('src/config/firebase-sdk.json', encoding='utf-8') as _f:
    SDK = json.load(_f)
SDK_VERSION = SDK['version']

# Política de conteúdo (CSP) num <meta>: o GitHub Pages não deixa configurar cabeçalhos. Veja docs/ENGENHARIA.md e a issue #66.
# Em PRODUÇÃO só entrou depois que o dono conferiu o /dev/ no celular (login, nuvem, foto, importar PDF, buscar do banco) com ela ligada: ligada em 29/11/2026.
CSP_PROD = True

class _Scripts(HTMLParser):
    """Acha o texto de cada <script> embutido que EXECUTA (sem src e que não seja só dado)."""
    def __init__(self):
        super().__init__(convert_charrefs=False); self.atual = None; self.corpos = []
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        self.atual = [] if tag == 'script' and 'src' not in a and a.get('type') not in ('text/plain', 'application/json') else None
    def handle_data(self, d):
        if self.atual is not None: self.atual.append(d)
    def handle_endtag(self, tag):
        if tag == 'script' and self.atual is not None: self.corpos.append(''.join(self.atual)); self.atual = None

def politica_de_conteudo(env, html):
    """Texto da CSP para o ambiente, com o hash de cada script embutido (nada de 'unsafe-inline' em script)."""
    p = _Scripts(); p.feed(html)
    hashes = ["'sha256-" + base64.b64encode(hashlib.sha256(c.encode('utf-8')).digest()).decode() + "'" for c in p.corpos]
    conexoes = ["'self'"]
    scripts = ["'self'"] + hashes + ['blob:']                 # blob: = leitor de PDF (módulo carregado só na hora de importar)
    if env in ('dev', 'prod'):
        scripts.append('https://www.gstatic.com')             # Firebase SDK (com SRI)
        conexoes += ['https://*.googleapis.com', 'https://*.firebaseio.com', 'wss://*.firebaseio.com', 'https://*.workers.dev']   # login, banco e porteiro
    if env == 'emu':
        scripts.append('https://www.gstatic.com')
        conexoes += ['http://127.0.0.1:9099', 'http://127.0.0.1:8080', 'ws://127.0.0.1:8080']                              # só os emuladores locais
    diretivas = [
        "default-src 'self'", 'script-src ' + ' '.join(scripts), "style-src 'self' 'unsafe-inline'",   # estilos em linha (style="...") são muitos; script é o que importa
        "img-src 'self' data: blob:", "font-src 'self'", 'connect-src ' + ' '.join(conexoes),
        "worker-src 'self' blob:", "manifest-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
    ]
    return '; '.join(diretivas)

def build(env, out, vendor=True):
    def read(path):
        with open(path, encoding='utf-8') as f:
            return f.read()
    html = read('src/index.html')
    js = '\n'.join(read(p) for p in sorted(glob.glob('src/js/*.js')))
    # carimbo da versão (commit) para o CI conferir, depois de publicar, que o site no ar é exatamente o que foi testado
    html = html.replace('/*VERSAO*/', os.environ.get('BUILD_SHA', 'local'))
    html = html.replace('/*CSS*/', '\n'.join(read(p) for p in sorted(glob.glob('src/css/*.css'))))   # styles.css e depois theme.css
    html = html.replace('/*CHARTJS*/', (read('src/vendor/chart.js') if vendor else '').replace('</script>', '<\\/script>'))
    # leitor de PDF (importar fatura/extrato; pdf.js em módulo ES, build "legacy" para navegadores mais antigos): vai como texto e só é executado quando a pessoa usa a importação
    pdf = lambda n: (read(f'src/vendor/{n}') if vendor else '').replace('</script>', '<\\/script>')
    html = html.replace('/*PDFLIB*/', pdf('pdf.min.mjs')).replace('/*PDFWORKER*/', pdf('pdf.worker.min.mjs'))
    sdk = ''
    emulador = ''
    if env == 'emu':
        # SÓ para os testes E2E da nuvem (npm run e2e:nuvem): projeto de demonstração e emuladores locais de Auth e Firestore.
        # Nunca é publicado (o CI publica só prod e dev) e há teste que garante que prod/dev não contêm nada disto.
        cfg = {'apiKey': 'chave-do-emulador', 'authDomain': 'localhost', 'projectId': 'demo-orcamento', 'appId': '1:1:web:emulador'}
        emulador = "this.auth.useEmulator('http://127.0.0.1:9099',{disableWarnings:true});this.db.useEmulator('127.0.0.1',8080);"
    if env in ('dev', 'prod', 'emu'):
        cfg = cfg if env == 'emu' else json.loads(read(f'src/config/firebase.{env}.json'))
        js = js.replace('/*FIREBASE*/null', json.dumps(cfg))
        nomes = ('app', 'auth', 'firestore') + (('app-check',) if cfg.get('appCheckKey') else ())   # App Check: só quando a chave do reCAPTCHA estiver na configuração
        faltam = [n for n in nomes if n not in SDK['sri']]
        if faltam:
            raise SystemExit(f'firebase-sdk.json sem hash (SRI) para: {faltam}. Rode: python tools/atualizar-sdk.py {SDK_VERSION}')
        sdk = ''.join(f'<script src="https://www.gstatic.com/firebasejs/{SDK_VERSION}/firebase-{n}-compat.js" integrity="{SDK["sri"][n]}" crossorigin="anonymous"></script>\n'
                      for n in nomes)
    js = js.replace('/*EMULADOR*/', emulador)
    js = js.replace('/*FIREBASE*/null', 'null')  # no modo local não há Firebase (nos outros, já foi trocado acima)
    js = js.replace("/*ENV*/'local'", json.dumps(env)).replace('/*SEED*/null', 'null')
    html = html.replace('<!--FBSDK-->', sdk).replace('/*APP*/', js.replace('</script>', '<\\/script>'))
    if env == 'dev':
        html = html.replace('<title>Meu Orçamento</title>', '<title>[TESTE] Meu Orçamento</title>')
    if env == 'local':
        # No computador do dono: a aba mostra [LOCAL] para não confundir com teste ou produção (sem mexer no layout)
        html = html.replace('<title>Meu Orçamento</title>', '<title>[LOCAL] Meu Orçamento</title>')
    if env != 'prod' or CSP_PROD:
        html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="' + politica_de_conteudo(env, html) + '">', 1)
    os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
    with open(out, 'w', encoding='utf-8') as f:
        f.write(html)
    if os.path.basename(out) == 'index.html':          # site de verdade: leva junto manifesto, ícones e service worker
        shutil.copytree('src/static', os.path.dirname(out) or '.', dirs_exist_ok=True)
    return len(html)

if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--env', choices=['local', 'dev', 'prod', 'emu'], default='local')
    ap.add_argument('--out', default='dist/index.html')
    ap.add_argument('--no-vendor', action='store_true', help='só para testes: não embute o Chart.js nem o leitor de PDF')
    a = ap.parse_args()
    print(f'{a.out} gerado ({a.env}, {build(a.env, a.out, not a.no_vendor)} bytes)')
