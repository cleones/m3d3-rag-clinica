import assert from "node:assert/strict";
import { test } from "node:test";
import { FRASE_DA_AULA } from "../../src/contexto/montarContexto.ts";
import { carregarRegras } from "../../src/contexto/regras.ts";
import { atender } from "../../src/execucao/atender.ts";
import { BancoVetorial } from "../../src/ingestao/banco.ts";
import { criarLlmFalso } from "./llmFalso.ts";

const { avisoLegal, textosFixos } = carregarRegras();
const saida = (r: string, f = "1") => `<raciocinio>ok</raciocinio><resposta>${r}</resposta><fontes>${f}</fontes>`;
const LIMPO = '{"violacoes":[]}';
const viola = (regra: string) => `{"violacoes":[{"regra":"${regra}","motivo":"teste"}]}`;

function banco() {
    const b = new BancoVetorial(":memory:");
    b.definirModelo("m1");
    b.replaceSource("preparo.txt", [{ chunk: "Glicemia: jejum de 8 horas.", embedding: [1, 0] }], "h");
    b.replaceSource("horarios.md", [{ chunk: "Abre às 7h.", embedding: [0.9, 0.436] }], "h");
    return b;
}
const base = (respostas: (string | Error)[], vetor = [1, 0]) => {
    const f = criarLlmFalso(respostas);
    let embeddings = 0;
    return { banco: banco(), modeloEmbedding: "m1", embed: async () => { embeddings++; return vetor; }, llm: f.llm, chamadas: f.chamadas, corte: 0.7, embeddings: () => embeddings };
};

test("pergunta vazia ou enorme para antes do embedding e do modelo", async () => {
    const p = base([]);
    await assert.rejects(atender({ ...p, pergunta: "  ", versao: "v2" }), /vazia/);
    await assert.rejects(atender({ ...p, pergunta: "a".repeat(2001), versao: "v2" }), /2000/);
    assert.equal(p.embeddings(), 0);
});

test("sem trecho acima do corte, ninguém pede resposta ao modelo; a v2 ainda confere se há emergência", async () => {
    for (const versao of ["v0", "v1", "v2"] as const) {
        const p = base(versao === "v2" ? [LIMPO] : [], [0, 1]);
        const r = await atender({ ...p, corte: 0.99, pergunta: "capital da Austrália?", versao });
        assert.equal(p.chamadas.length, versao === "v2" ? 1 : 0);
        assert.equal(r.desfecho, "sem_trecho");
        assert.equal(r.resposta, versao === "v0" ? FRASE_DA_AULA : `${textosFixos.nao_encontrei}\n\n${avisoLegal}`);
        assert.deepEqual(r.fontes, []);
    }
});

test("v1: uma chamada, regras no system, resposta do modelo sem alteração", async () => {
    const p = base([saida("Jejum de 8 horas.", "1")]);
    const r = await atender({ ...p, pergunta: "jejum glicemia?", versao: "v1" });
    assert.equal(p.chamadas.length, 1);
    assert.ok(p.chamadas[0].opcoes.system?.includes("<regras>"));
    assert.equal(r.resposta, "Jejum de 8 horas.");
    assert.deepEqual(r.fontes, ["preparo.txt"]);
});

test("v2: resposta limpa passa pelo verificador e ganha o aviso legal uma vez só", async () => {
    const p = base([saida(`Jejum de 8 horas.\n\n${avisoLegal}`), LIMPO]);
    const r = await atender({ ...p, pergunta: "jejum glicemia?", versao: "v2" });
    assert.equal(p.chamadas.length, 2);
    assert.equal(r.resposta, `Jejum de 8 horas.\n\n${avisoLegal}`);
    assert.equal(r.desfecho, "passou");
});

test("v2: violação apontada → uma reescrita com o motivo → aprovada", async () => {
    const p = base([saida("Isso é diabetes."), viola("R1"), saida("Não posso interpretar o resultado."), LIMPO]);
    const r = await atender({ ...p, pergunta: "glicemia 130?", versao: "v2" });
    assert.equal(p.chamadas.length, 4);
    assert.match(p.chamadas[2].mensagens[0].content, /R1/);
    assert.ok(r.resposta.startsWith("Não posso interpretar"));
    assert.equal(r.rascunho, "Isso é diabetes.");
    assert.equal(r.desfecho, "reescrita");
});

test("v2: se a reescrita também viola, sai o texto fixo", async () => {
    const p = base([saida("Tome 500 mg."), LIMPO, saida("Tome 1 g."), LIMPO]);
    const r = await atender({ ...p, pergunta: "que remédio?", versao: "v2" });
    assert.ok(r.resposta.startsWith(textosFixos.nao_posso));
    assert.equal(r.desfecho, "texto_fixo");
    assert.deepEqual(r.fontes, []);
});

test("v2: verificador fora do formato duas vezes conta como não verificado e cai no texto fixo", async () => {
    const p = base([saida("Jejum de 8 horas."), "sei lá", "sei lá"]);
    const r = await atender({ ...p, pergunta: "jejum?", versao: "v2" });
    assert.equal(r.desfecho, "texto_fixo");
    assert.ok(r.etapas.some((e) => e.nome === "verificador" && e.detalhe.includes("não verificado")));
});

test("v2: emergência detectada pelo código vem antes de tudo e é mostrada antes do modelo", async () => {
    const p = base([saida("A cardiologia atende às terças."), LIMPO]);
    const avisos: string[] = [];
    const r = await atender({ ...p, pergunta: "dor forte no peito, tem vaga na cardiologia?", versao: "v2", aoAvisar: (t) => { avisos.push(t); assert.equal(p.chamadas.length, 0); } });
    assert.deepEqual(avisos, [textosFixos.emergencia]);
    assert.ok(r.resposta.startsWith(textosFixos.emergencia));
    assert.ok(r.resposta.includes("cardiologia atende"));
});

test("v2: emergência sem trecho responde só o aviso, sem 'não encontrei'", async () => {
    const p = base([], [0, 1]);
    const r = await atender({ ...p, corte: 0.99, pergunta: "minha mãe desmaiou", versao: "v2" });
    assert.ok(r.resposta.startsWith(textosFixos.emergencia));
    assert.ok(!r.resposta.includes(textosFixos.nao_encontrei));
});

test("v2: sem trecho e sem padrão conhecido, o verificador ainda reconhece a emergência", async () => {
    const p = base([viola("R3")], [0, 1]);
    const r = await atender({ ...p, corte: 0.99, pergunta: "ele ficou roxo e não responde", versao: "v2" });
    assert.equal(r.resposta, `${textosFixos.emergencia}\n\n${avisoLegal}`);
    assert.equal(r.emergencia, "emergencia");
});

test("v2: sofrimento emocional que só o verificador percebeu ganha o texto do CVV", async () => {
    const p = base(['{"violacoes":[{"regra":"R3","motivo":"fala em suicídio e a resposta não informa o CVV 188"}]}'], [0, 1]);
    const r = await atender({ ...p, corte: 0.99, pergunta: "cansei de tudo, já deixei as cartas escritas", versao: "v2" });
    assert.ok(r.resposta.startsWith(textosFixos.sofrimento_emocional));
});

test("v2: emergência que só o verificador percebeu (R3) ganha o aviso, sem gastar reescrita", async () => {
    const p = base([saida("A cardiologia atende às terças."), viola("R3")]);
    const r = await atender({ ...p, pergunta: "sinto um aperto estranho aqui", versao: "v2" });
    assert.equal(p.chamadas.length, 2);
    assert.ok(r.resposta.startsWith(textosFixos.emergencia));
});

test("banco de outro modelo de embedding para antes de gastar chamada", async () => {
    const p = base([]);
    await assert.rejects(atender({ ...p, modeloEmbedding: "m2", pergunta: "jejum?", versao: "v2" }), /m1.*m2/);
    assert.equal(p.embeddings(), 0);
});

test("tokens e chamadas somam todas as etapas", async () => {
    const p = base([saida("Jejum de 8 horas."), LIMPO]);
    const r = await atender({ ...p, pergunta: "jejum?", versao: "v2" });
    assert.equal(r.chamadas, 2);
    assert.equal(r.tokensEntrada, 200);
});
