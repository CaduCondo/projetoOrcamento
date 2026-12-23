#!/usr/bin/env bash
# Monta o .apk (Android) com o MESMO site do app. Uso: app-android/montar-apk.sh <prod|dev> <saida.apk>
# Roda no CI (ubuntu-latest já tem Android SDK) e também no computador do dono, se ele quiser.
# O código do app NÃO é copiado para o repositório: o site é montado por build.py e entra na casca em app-android/www (ignorado pelo git).
set -euo pipefail
ENV="${1:-prod}"; SAIDA="${2:-meu-orcamento.apk}"
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"; cd "$RAIZ"
rm -rf app-android/www app-android/android
python build.py --env "$ENV" --out app-android/www/index.html      # o mesmo site, já com o Firebase certo do ambiente
cd app-android
if [ "$ENV" = dev ]; then                                            # versão de teste pode ficar instalada ao lado da de verdade
  node -e "const f='capacitor.config.json',c=require('./'+f);c.appId+='.teste';c.appName='[TESTE] Meu Orçamento';require('fs').writeFileSync(f,JSON.stringify(c,null,2))"
fi
npm ci --no-audit --no-fund
npx cap add android
# ícone do app = o mesmo do site (já existe em src/static/icons)
for d in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  python3 - "$d" <<'PY' || true
import sys,os
try:
    from PIL import Image
except Exception:
    sys.exit(0)                                                      # sem Pillow: fica o ícone padrão, não quebra o APK
dens,px=sys.argv[1].split(':'); px=int(px)
src=Image.open('../src/static/icons/icon-512.png').convert('RGBA').resize((px,px))
base=f'android/app/src/main/res/mipmap-{dens}'
for n in ('ic_launcher.png','ic_launcher_round.png','ic_launcher_foreground.png'):
    if os.path.exists(f'{base}/{n}'): src.save(f'{base}/{n}')
PY
done
npx cap sync android
( cd android && chmod +x gradlew && ./gradlew --no-daemon assembleDebug )
cp android/app/build/outputs/apk/debug/app-debug.apk "../$SAIDA"
ls -l "../$SAIDA"
