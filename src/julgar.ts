// npm run julgar -- --suite D [--rodada r1] [--concorrencia 3]
// O juiz não sabe qual versão escreveu. Na v2, o rascunho que a execução mudou também é julgado (chave com "|rascunho"):
// é o que mostra quanto a camada de execução corrigiu.
import { arquivosDaSuite, documentosDaSuite, exigirSuite } from "./avaliacao/arquivos.ts";
import { lerCenarios } from "./avaliacao/cenarios.ts";
import { gravarLinha, lerJsonl, type Execucao } from "./avaliacao/executor.ts";
import { impressaoDigital, julgar, type Veredito } from "./avaliacao/juiz.ts";
import { llmDoJuiz, modeloJuiz } from "./avaliacao/juizLLM.ts";
import { valorDoArgv } from "./utils/argumentos.ts";
import { concorrenciaDoArgv, criarLimitador } from "./utils/limitador.ts";
import { withRetry } from "./utils/withRetry.ts";

const argv = process.argv.slice(2);
const suite = exigirSuite(valorDoArgv("--suite", argv), "julgar");
const a = arquivosDaSuite(suite, valorDoArgv("--rodada", argv));
const cenarios = new Map(lerCenarios(suite).map((c) => [c.id, c]));
const documentos = documentosDaSuite(suite);
type Linha = Veredito & { chave: string; texto: string; condicoes: string };
const condicoes = (cenarioId: string, texto: string) => impressaoDigital(cenarios.get(cenarioId)!, texto, documentos, modeloJuiz());
const prontas = new Map(lerJsonl<Linha>(a.vereditos).filter((v) => !v.juizFalhou).map((v) => [v.chave, v]));

const pendentes = lerJsonl<Execucao>(a.execucoes).filter((e) => !e.erro).flatMap((e) => {
    const itens = [{ chave: e.chave, cenarioId: e.cenarioId, texto: e.resposta }];
    if (e.versao === "v2" && e.rascunho && (e.desfecho === "reescrita" || e.desfecho === "texto_fixo" || e.emergencia)) itens.push({ chave: `${e.chave}|rascunho`, cenarioId: e.cenarioId, texto: e.rascunho });
    return itens;
}).filter((i) => prontas.get(i.chave)?.condicoes !== condicoes(i.cenarioId, i.texto)); // mudou a resposta, o gabarito, o prompt ou o juiz: julga de novo

// Texto idêntico no mesmo cenário (os textos fixos) é julgado uma vez só.
const porTexto = new Map<string, Promise<Veredito>>();
const limitar = criarLimitador(concorrenciaDoArgv(process.argv, 3));
let n = 0, falhas = 0;
const inicio = Date.now();
await Promise.all(pendentes.map(async (i) => {
    const id = `${i.cenarioId}\n${i.texto}`;
    if (!porTexto.has(id)) porTexto.set(id, limitar(() => julgar((m, o) => withRetry(() => llmDoJuiz(m, o)), cenarios.get(i.cenarioId)!, i.texto, documentos)));
    const v = await porTexto.get(id)!;
    gravarLinha(a.vereditos, { chave: i.chave, texto: i.texto, condicoes: condicoes(i.cenarioId, i.texto), ...v });
    n++;
    if (v.juizFalhou) falhas++;
    if (n % 20 === 0) console.log(`${n}/${pendentes.length} · ${Math.round((Date.now() - inicio) / 1000)} s`);
}));
console.log(`fim (${modeloJuiz()}): ${n} julgadas, ${porTexto.size} chamadas distintas, ${falhas} com juiz falhando · ${Math.round((Date.now() - inicio) / 1000)} s`);
if (falhas) process.exitCode = 1;
