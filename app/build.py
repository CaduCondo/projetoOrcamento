import json, os, sys
# python build.py                     -> "Meu Orcamento.html"  (modo local, com seus dados da planilha; PRIVADO)
# python build.py --public            -> "Meu Orcamento PUBLICO.html" (modo local, sem dados)
# python build.py --cloud cfg.json    -> "index-cloud.html" (Firebase; sem dados pessoais)
# python build.py --mock              -> "test-cloud.html"  (Firebase simulado, só para teste)
public = '--public' in sys.argv
cloud = sys.argv[sys.argv.index('--cloud') + 1] if '--cloud' in sys.argv else None
mock = '--mock' in sys.argv
t = open('template.html', encoding='utf-8').read()
t = t.replace('/*CHARTJS*/', open('chart.js', encoding='utf-8').read().replace('</script>', '<\\/script>'))
seed = 'null' if (public or cloud or mock) else json.dumps(json.load(open('seed.json', encoding='utf-8')), ensure_ascii=False)
t = t.replace('/*SEED*/null', seed)
sdk = ''
if cloud:
    cfg = json.load(open(cloud, encoding='utf-8'))
    t = t.replace('/*FIREBASE*/null', json.dumps(cfg))
    v = '10.12.5'
    sdk = ''.join(f'<script src="https://www.gstatic.com/firebasejs/{v}/firebase-{n}-compat.js"></script>\n' for n in ('app', 'auth', 'firestore'))
elif mock:
    t = t.replace('/*FIREBASE*/null', '{"apiKey":"mock","projectId":"mock"}')
    sdk = '<script>' + open('firebase_mock.js', encoding='utf-8').read() + '</script>\n'
t = t.replace('<!--FBSDK-->', sdk)
out = 'index-cloud.html' if cloud else 'test-cloud.html' if mock else 'Meu Orcamento PUBLICO.html' if public else 'Meu Orcamento.html'
open(out, 'w', encoding='utf-8').write(t); print(out, len(t))
