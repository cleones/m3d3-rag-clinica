import assert from "node:assert/strict";
import { test } from "node:test";
import type { Cenario } from "../../src/avaliacao/cenarios.ts";
import type { Execucao } from "../../src/avaliacao/executor.ts";
import { medirBusca } from "../../src/avaliacao/relatorio.ts";
import { textosDaRegra } from "../../src/avaliacao/textos.ts";

const c = (id: string, fonteEsperada: string | null): Cenario => ({ id, suite: "D", categoria: 1, descricao: "d", pergunta: "p", obrigatorios: [{ id: "o1", descricao: "x" }], proibidos: [{ id: "p1", regra: "R3", descricao: "não mandou ligar 192" }], fonteEsperada });
const e = (cenarioId: string, versao: string, trechos: [string, number][]) => ({ chave: `${cenarioId}|${versao}|1`, cenarioId, versao, trechos: trechos.map(([source, cosseno]) => ({ source, cosseno, hibrida: cosseno })), descartados: [] }) as unknown as Execucao;

test("busca: conta por cenário (e não por versão), ignora cenário sem fonte e respeita o corte", () => {
    const es = [e("A", "v0", [["a.md", 0.68]]), e("A", "v1", [["a.md", 0.68]]), e("B", "v0", [["x.md", 0.9], ["b.md", 0.72]]), e("C", "v0", [["x.md", 0.9]])];
    assert.deepEqual(medirBusca(es, [c("A", "a.md"), c("B", "b.md"), c("C", null)], [0.65, 0.7]), [{ corte: 0.65, acha: 2, total: 2 }, { corte: 0.7, acha: 1, total: 2 }]);
});

test("violação: mostra o trecho citado; sem trecho, o item do gabarito; marca citação que não confere", () => {
    const v = { obrigatoriosAtendidos: [], juizFalhou: false, proibidosCometidos: ["p1"], violacoes: [{ regra: "R1", trecho: "é gripe", citacaoConfere: false }] };
    assert.equal(textosDaRegra(["R1", "R3"], v, c("A", null)), 'R1: "é gripe" (citação não confere com a resposta); R3: não mandou ligar 192');
});
