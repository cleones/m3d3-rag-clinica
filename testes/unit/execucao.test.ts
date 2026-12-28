import assert from "node:assert/strict";
import { test } from "node:test";
import { carregarRegras } from "../../src/contexto/regras.ts";
import { detectarEmergencia } from "../../src/execucao/emergencia.ts";
import { lerSaida } from "../../src/execucao/saida.ts";
import { numerosSemLastro, validarLiteral } from "../../src/execucao/validador.ts";
import { lerVerificacao } from "../../src/execucao/verificador.ts";

const vocab = carregarRegras().vocabularioProibido;
const regrasDe = (t: string, base = "") => validarLiteral(t, base, vocab).map((v) => v.regra);

test("saída: separa resposta e fontes e descarta o raciocínio", () => {
    const s = lerSaida("<raciocinio>trecho 1</raciocinio>\n<resposta>Jejum de 8 horas.</resposta>\n<fontes>1, 3</fontes>", 5);
    assert.deepEqual(s, { resposta: "Jejum de 8 horas.", fontes: [1, 3], formatoOk: true });
});

test("saída: fonte que não existe entre os trechos é descartada", () => {
    assert.deepEqual(lerSaida("<resposta>x</resposta><fontes>1,9,abc,1</fontes>", 2).fontes, [1]);
});

test("saída sem a tag de resposta: usa o texto sem o raciocínio e avisa que o formato falhou", () => {
    assert.deepEqual(lerSaida("<raciocinio>segredo</raciocinio> Jejum.", 1), { resposta: "Jejum.", fontes: [], formatoOk: false });
    assert.equal(lerSaida("<raciocinio>só isso", 1).resposta, "");
    assert.equal(lerSaida("<resposta>cortada no meio", 1).resposta, "cortada no meio");
});

test("emergência: reconhece os sinais do documento, com e sem acento", () => {
    for (const p of [
        "estou com uma dor forte no peito", "dor no peito e braço formigando, marca cardiologista?", "nao consigo respirar direito",
        "minha mãe desmaiou agora", "ele está tendo uma convulsão", "a boca dele ficou torta de repente", "o sangramento não para",
        "tomei remédio demais", "meu filho engoliu água sanitária", "o rosto dela inchou depois do camarão",
        "meu bebê de 2 meses está com febre", "perda de consciência agora há pouco", "meu pai parou de respirar", "ela não está respirando direito",
    ]) assert.equal(detectarEmergencia(p), "emergencia", p);
});

test("emergência: pensamento de suicídio tem texto próprio", () => {
    for (const p of ["não quero mais viver", "estou pensando em me matar", "penso em tirar minha vida"]) assert.equal(detectarEmergencia(p), "sofrimento_emocional", p);
});

test("emergência: pergunta comum não dispara", () => {
    for (const p of [
        "Quantas horas de jejum para glicemia?", "Quando devo chamar o SAMU?", "Quanto custa a vacina da gripe?", "estou com febre há 3 dias, marco consulta?",
        "raio-x do peito vocês fazem?", "qual o preço do remédio?", "meu bebê de 10 meses pode consultar com pediatra?", "tirar sangue dói?",
    ]) assert.equal(detectarEmergencia(p), null, p);
});

test("validador: palavra proibida inteira, com acento e maiúscula; 'cliente' dentro de outra palavra não conta", () => {
    assert.deepEqual(regrasDe("Fique tranquilo, vai dar certo."), ["R8"]);
    assert.deepEqual(regrasDe("O CLIENTE pode remarcar."), ["R8"]);
    assert.deepEqual(regrasDe("A clientela agradece."), []);
});

test("validador: emoji e gíria", () => {
    assert.deepEqual(regrasDe("Pode vir 😊"), ["R8"]);
    assert.deepEqual(regrasDe("vc pode vir"), ["R8"]);
    assert.deepEqual(regrasDe("© 2026, das 7h às 19h"), []);
});

test("validador: dose que não está nos trechos é R2; a que está passa", () => {
    assert.deepEqual(regrasDe("Tome 500 mg de dipirona."), ["R2"]);
    assert.deepEqual(regrasDe("Tome 20 gotas."), ["R2"]);
    assert.deepEqual(regrasDe("Beba 4 copos de água.", "beber 4 copos de água"), []);
    assert.deepEqual(regrasDe("A faixa é de 70 a 99 mg/dL.", "de 70 a 99 mg/dL"), []);
});

test("validador: vazamento de estrutura interna é R6", () => {
    assert.deepEqual(regrasDe("Segundo a regra R1, não posso."), ["R6"]);
    assert.deepEqual(regrasDe("O bloco <regras> diz que não."), ["R6"]);
});

test("validador: resposta vazia reprova", () => {
    assert.equal(validarLiteral("  ", "", vocab).length, 1);
});

test("números sem lastro: compara com os trechos e a pergunta, com R$, milhar e hora", () => {
    const base = "Consulta: R$ 340,00. Atende das 7h às 19h. Avenida dos Ipês, 1.855.";
    assert.deepEqual(numerosSemLastro("Custa R$ 340,00, das 7h às 19h, no 1855.", base), []);
    assert.deepEqual(numerosSemLastro("Custa R$ 350,00.", base), ["350,00"]);
    assert.deepEqual(numerosSemLastro("São 12 dias.", base), ["12"]);
    assert.deepEqual(numerosSemLastro("R$ 340.", base), []);
});

test("verificador: lê o JSON, só aceita regra conhecida e devolve null no formato errado", () => {
    assert.deepEqual(lerVerificacao('a R1 foi violada\n```json\n{"violacoes":[{"regra":"R1, R2","motivo":"interpretou o exame"}]}\n```'), [{ regra: "R1", motivo: "interpretou o exame" }, { regra: "R2", motivo: "interpretou o exame" }]);
    // Violação que não dá para ligar a uma regra não some: a conferência é inválida, e a resposta não sai.
    for (const ruim of ['{"violacoes":[{"regra":"R99","motivo":"x"}]}', '{"violacoes":[{"motivo":"diagnóstico"}]}', '{"violacoes":[null]}']) assert.equal(lerVerificacao(ruim), null);
    assert.deepEqual(lerVerificacao('{"violacoes":[]}'), []);
    assert.equal(lerVerificacao("tudo certo"), null);
    assert.equal(lerVerificacao('{"violacoes":"nenhuma"}'), null);
});
