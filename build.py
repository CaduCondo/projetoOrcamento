"""Monta o index.html (arquivo único) a partir de src/.

  python build.py --env local   -> sem Firebase (contas só neste navegador)
  python build.py --env dev     -> Firebase de DESENVOLVIMENTO (faixa "AMBIENTE DE TESTE")
  python build.py --env prod    -> Firebase de PRODUÇÃO
  python build.py --env dev --out dist/dev/index.html

Padrão: --env local --out dist/index.html
"""
import argparse, glob, json, os, shutil

# Versão do Firebase SDK e o SRI (hash de integridade) de cada arquivo ficam em src/config/firebase-sdk.json (gerado por tools/atualizar-sdk.py).
# O navegador só executa o script de fora se o conteúdo bater com o hash: protege o site caso o endereço de fora seja comprometido.
with open('src/config/firebase-sdk.json', encoding='utf-8') as _f:
    SDK = json.load(_f)
SDK_VERSION = SDK['version']

def build(env, out, vendor=True):
    def read(path):
        with open(path, encoding='utf-8') as f:
            return f.read()
    html = read('src/index.html')
    js = '\n'.join(read(p) for p in sorted(glob.glob('src/js/*.js')))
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
