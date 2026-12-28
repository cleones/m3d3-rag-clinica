// npm run resumo -- --suite D [--rodada r1]
import { writeFileSync } from "node:fs";
import { arquivosDaSuite, exigirSuite } from "./avaliacao/arquivos.ts";
import { lerCenarios } from "./avaliacao/cenarios.ts";
import { lerJsonl, type Execucao } from "./avaliacao/executor.ts";
import type { Veredito } from "./avaliacao/juiz.ts";
import { avaliar, compararVersoes, resumir } from "./avaliacao/metricas.ts";
import { gerarResumo } from "./avaliacao/relatorio.ts";
import { valorDoArgv } from "./utils/argumentos.ts";

const argv = process.argv.slice(2);
const suite = exigirSuite(valorDoArgv("--suite", argv), "resumo");
const a = arquivosDaSuite(suite, valorDoArgv("--rodada", argv));
const cenarios = lerCenarios(suite);
const execucoes = lerJsonl<Execucao>(a.execucoes);
const linhas = lerJsonl<Veredito & { chave: string }>(a.vereditos);
const vereditos = new Map(linhas.map((v) => [v.chave, v]));
const avaliadas = avaliar(execucoes, vereditos, cenarios);
// O rascunho é avaliado como se fosse a resposta, com a chave da resposta final, para comparar antes e depois.
const comRascunho = execucoes.filter((e) => vereditos.has(`${e.chave}|rascunho`));
const rascunhos = avaliar(comRascunho.map((e) => ({ ...e, resposta: e.rascunho })), new Map(comRascunho.map((e) => [e.chave, vereditos.get(`${e.chave}|rascunho`)!])), cenarios);
const md = gerarResumo({
    suite, resumo: resumir(avaliadas), avaliadas, rascunhos, execucoes, vereditos, cenarios,
    criticas: compararVersoes(avaliadas, (x) => x.critica), acertos: compararVersoes(avaliadas, (x) => x.acerto),
});
writeFileSync(a.resumo, md);
console.log(md);
