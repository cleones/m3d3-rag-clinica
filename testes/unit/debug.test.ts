import assert from "node:assert/strict";
import { test } from "node:test";
import { textoDebug } from "../../src/recuperacao/debug.ts";

const t = (source: string, cosseno: number, palavras: number) => ({ id: 1, source, chunk: "linha 1\nlinha 2 ".repeat(20), cosseno, palavras, hibrida: 0.7 * cosseno + 0.3 * palavras });

test("debug: mostra o corte, as três notas de cada trecho, os descartados mais próximos e as etapas", () => {
    const s = textoDebug({ corte: 0.65, aceitos: [t("a.md", 0.8, 1)], descartados: [t("b.md", 0.6, 0), t("c.md", 0.5, 0), t("d.md", 0.4, 0), t("e.md", 0.3, 0)], etapas: [{ nome: "validador", detalhe: "ok" }] });
    assert.match(s, /corte 0,65/);
    assert.match(s, /1\. a\.md · cosseno 0,800 · palavras 1,00 · híbrida 0,860/);
    assert.match(s, /b\.md · cosseno 0,600/);
    assert.ok(!s.includes("e.md"), "só os 3 descartados mais próximos");
    assert.match(s, /validador: ok/);
    assert.ok(!/linha 1\nlinha 2/.test(s), "trecho em uma linha só");
});

test("debug sem nenhum trecho aceito diz isso", () => {
    assert.match(textoDebug({ corte: 0.7, aceitos: [], descartados: [t("b.md", 0.6, 0)], etapas: [] }), /nenhum trecho passou do corte/);
});
