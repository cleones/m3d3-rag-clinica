import assert from "node:assert/strict";
import { test } from "node:test";
import { BancoVetorial } from "../../src/ingestao/banco.ts";
import { buscar } from "../../src/recuperacao/buscar.ts";
import { cosineSimilarity, hybridScore, keywordScore, palavrasDe } from "../../src/recuperacao/pontuacao.ts";

test("cosseno: iguais 1, perpendiculares 0, vetor zerado 0, dimensões diferentes erro", () => {
    assert.equal(cosineSimilarity([1, 0], [2, 0]), 1);
    assert.equal(cosineSimilarity([1, 0], [0, 3]), 0);
    assert.equal(cosineSimilarity([0, 0], [1, 1]), 0);
    assert.throws(() => cosineSimilarity([1], [1, 2]), /dimens/);
});

test("palavras: sem acento, sem pontuação, sem palavra vazia", () => {
    assert.deepEqual(palavrasDe("Quantos dias de FÉRIAS eu posso tirar?"), ["quantos", "dias", "ferias", "posso", "tirar"]);
});

test("palavra-chave casa sem acento, com pontuação e no plural", () => {
    assert.equal(keywordScore("ferias?", "As férias são de 30 dias"), 1);
    assert.equal(keywordScore("consulta", "Agendar consultas"), 1);
    assert.equal(keywordScore("convênio aceito", "Convênios: VitaPlena"), 0.5);
    assert.equal(keywordScore("de a o?", "qualquer texto"), 0);
});

test("híbrida: 70% cosseno e 30% palavra-chave por padrão", () => {
    assert.ok(Math.abs(hybridScore(0.8, 0.5) - 0.71) < 1e-9);
});

function bancoCom(itens: { source: string; chunk: string; embedding: number[] }[]) {
    const b = new BancoVetorial(":memory:");
    b.definirModelo("m1");
    for (const i of itens) b.replaceSource(i.source, [{ chunk: i.chunk, embedding: i.embedding }], "h");
    return b;
}

test("o corte vale sobre o cosseno, e a nota híbrida ordena", () => {
    const b = bancoCom([
        { source: "a", chunk: "texto sem a palavra", embedding: [0.8, 0.6] },   // cosseno 0,80; palavra 0 → híbrida 0,56
        { source: "b", chunk: "jejum de 8 horas", embedding: [0.75, 0.6614] },  // cosseno 0,75; palavra 1 → híbrida 0,825
        { source: "c", chunk: "jejum", embedding: [0.5, 0.866] },               // cosseno 0,50: fora, mesmo com a palavra
    ]);
    const r = buscar(b, "jejum", [1, 0], { corte: 0.7, topK: 5 });
    assert.deepEqual(r.aceitos.map((t) => t.source), ["b", "a"]);
    assert.deepEqual(r.descartados.map((t) => t.source), ["c"]);
});

test("corte configurável e limite de trechos", () => {
    const b = bancoCom([
        { source: "a", chunk: "x", embedding: [0.8, 0.6] },
        { source: "b", chunk: "y", embedding: [0.75, 0.6614] },
        { source: "c", chunk: "z", embedding: [0.5, 0.866] },
    ]);
    assert.equal(buscar(b, "q", [1, 0], { corte: 0.4, topK: 5 }).aceitos.length, 3);
    assert.deepEqual(buscar(b, "q", [1, 0], { corte: 0.4, topK: 1 }).aceitos.map((t) => t.source), ["a"]);
});
