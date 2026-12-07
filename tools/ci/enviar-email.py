"""Envia o e-mail do relatório do CI (montado por tools/ci/relatar.js em relatorio-ci/) pelo Gmail, sem biblioteca de fora.

Segredos do repositório (Settings > Secrets and variables > Actions), passo a passo em docs/TESTES.md:
  EMAIL_REMETENTE   conta Gmail que envia (pode ser a própria do dono)
  EMAIL_SENHA_APP   "senha de app" de 16 letras do Google (NÃO é a senha normal)
  EMAIL_PARA        opcional: para quem vai (vírgula separa vários); sem ele, vai para o próprio remetente
Uso: python tools/ci/enviar-email.py [pasta]   (com SIMULAR=1 só mostra o assunto e não envia)
"""
import os
import smtplib
import ssl
import sys
from email.message import EmailMessage
from pathlib import Path


def main() -> int:
    pasta = Path(sys.argv[1] if len(sys.argv) > 1 else "relatorio-ci")
    assunto = (pasta / "assunto.txt").read_text(encoding="utf-8").strip()
    html = (pasta / "email.html").read_text(encoding="utf-8")
    texto = (pasta / "resumo.md").read_text(encoding="utf-8")
    remetente = os.environ.get("EMAIL_REMETENTE", "").strip()
    senha = os.environ.get("EMAIL_SENHA_APP", "").replace(" ", "")
    para = [p.strip() for p in (os.environ.get("EMAIL_PARA") or remetente).split(",") if p.strip()]

    msg = EmailMessage()
    msg["Subject"] = assunto
    msg["From"] = f"CI Orçamento <{remetente}>"
    msg["To"] = ", ".join(para)
    msg.set_content(texto)                      # quem não abre HTML lê o texto
    msg.add_alternative(html, subtype="html")

    if os.environ.get("SIMULAR") == "1":
        print(f"[simulação] e-mail '{assunto}' para {len(para)} destinatário(s), {len(html)} bytes de HTML")
        return 0
    if not remetente or not senha:
        print("E-mail não configurado (faltam EMAIL_REMETENTE/EMAIL_SENHA_APP): nada enviado.")
        return 0
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, context=ssl.create_default_context(), timeout=30) as s:
        s.login(remetente, senha)
        s.send_message(msg)
    print(f"E-mail enviado: {assunto}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
