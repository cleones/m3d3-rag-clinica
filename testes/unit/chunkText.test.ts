import assert from "node:assert/strict";
import { test } from "node:test";
import { chunkText } from "../../src/ingestao/chunkText.ts";

test("texto vazio ou só com espaços não gera trecho", () => {
    assert.deepEqual(chunkText(""), []);
    assert.deepEqual(chunkText("  \n\n "), []);
});

test("texto menor que o tamanho vira um trecho só", () => {
    assert.deepEqual(chunkText("jejum de 8 horas", 500, 100), ["jejum de 8 horas"]);
});

test("nenhum trecho passa do tamanho e nenhuma palavra é cortada ao meio", () => {
    const palavras = Array.from({ length: 300 }, (_, i) => `palavra${i}`);
    const trechos = chunkText(palavras.join(" "), 200, 50);
    const conhecidas = new Set(palavras);
    assert.ok(trechos.length > 1);
    for (const t of trechos) {
        assert.ok(t.length <= 200, `trecho com ${t.length}`);
        for (const p of t.split(" ")) assert.ok(conhecidas.has(p), `palavra cortada: ${p}`);
    }
});

test("trechos vizinhos se sobrepõem e juntos cobrem o texto inteiro", () => {
    const palavras = Array.from({ length: 120 }, (_, i) => `p${i}`);
    const trechos = chunkText(palavras.join(" "), 100, 30);
    const vistas = new Set(trechos.flatMap((t) => t.split(" ")));
    assert.equal(vistas.size, 120);
    for (let i = 1; i < trechos.length; i++) {
        const primeira = trechos[i].split(" ")[0];
        assert.ok(trechos[i - 1].split(" ").includes(primeira), `sem sobreposição no trecho ${i}`);
    }
});

test("palavra maior que o tamanho não trava o laço", () => {
    const trechos = chunkText("a".repeat(1200), 500, 100);
    assert.ok(trechos.length >= 3);
    assert.ok(trechos.every((t) => t.length <= 500));
});

test("sobreposição maior ou igual ao tamanho é erro (seria laço infinito)", () => {
    assert.throws(() => chunkText("abc", 100, 100), /sobreposi/);
});
