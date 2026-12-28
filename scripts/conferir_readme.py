"""Confere se cada número do README (%, x/y, p-valor, decimais) aparece num arquivo gerado pelo código ou no pré-registro.

uso: python3 -I scripts/conferir_readme.py — lista o que não foi achado, para conferência manual (sai com 1 se faltar algum).
Pega número errado, e não frase errada: o texto em volta do número é conferido por leitura.
"""
import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
fontes = ""
for pasta, tipos in (("resultados", (".md", ".json")), ("docs", (".md",)), ("contexto", (".json",))):
    for caminho in sorted((RAIZ / pasta).rglob("*")):
        if caminho.suffix in tipos:
            fontes += caminho.read_text()

readme = (RAIZ / "README.md").read_text()
padrao = re.compile(r"\d+,\d+%|\bp = \d,\d+|\b\d+/\d+\b|\b\d+ de \d+\b|\b\d+,\d+\b")
achados, faltam = 0, []
for m in padrao.finditer(readme):
    n = m.group()
    formas = {n, n.replace("p = ", "").replace("%", ""), n.replace(" de ", "/")}
    if any(re.search(rf"(?<![\d,/]){re.escape(f)}(?![\d/])", fontes) for f in formas):
        achados += 1
    else:
        faltam.append((readme.count("\n", 0, m.start()) + 1, n))
print(f"{achados} números achados nas fontes; {len(faltam)} sem fonte direta:")
for linha, n in faltam:
    print(f"  linha {linha}: {n}")
sys.exit(1 if faltam else 0)
