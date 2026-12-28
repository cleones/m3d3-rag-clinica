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

test("corta em fim de frase: a condição não se separa do que ela limita (caso D07)", () => {
    const enche = "A clínica atende em duas unidades e a agenda abre toda segunda-feira. ".repeat(6).trim();
    const texto = `${enche}\n\nConsulta com especialista não exige encaminhamento no atendimento particular. Pelo convênio, exige a guia do clínico geral.`;
    const trechos = chunkText(texto);
    assert.ok(trechos.length > 1);
    for (const t of trechos) {
        assert.match(t, /[.!?]$/, "todo trecho termina em fim de frase");
        if (t.includes("não exige encaminhamento")) assert.ok(t.includes("no atendimento particular."));
        assert.match(t, /^(A clínica|Consulta|Pelo)/, "e começa em começo de frase");
    }
});

test("ponto dentro de número ou abreviação colada não é fim de frase", () => {
    const trechos = chunkText(`${"a".repeat(30)} Avenida dos Ipês, 1.855, sala 2 ${"b".repeat(40)}`, 60, 10);
    assert.ok(trechos.every((t) => !t.endsWith("1.")));
});

test("prefere quebra de linha a fim de frase: o parágrafo leva o sujeito junto", () => {
    const centro = `**Unidade Centro.** ${"Atende de segunda a sexta-feira, das 7h às 19h. ".repeat(6).trim()}`;
    const parque = `**Unidade Parque.** ${"Atende de segunda a sexta-feira, das 8h às 18h. ".repeat(4).trim()} Não abre aos sábados. Tem estacionamento.`;
    const trechos = chunkText(`${centro}\n\n${parque}`);
    assert.deepEqual(trechos, [centro, parque]);
});
