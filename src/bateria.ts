// npm run bateria -- --suite D [--execucoes 3] [--versoes v0,v1,v2] [--cenarios D01,D02] [--rodada r1] [--concorrencia 3]
import { arquivosDaSuite, exigirSuite, pastasDaSuite } from "./avaliacao/arquivos.ts";
import { lerCenarios } from "./avaliacao/cenarios.ts";
import { rodarSuite } from "./avaliacao/executor.ts";
import { responder } from "./clients/llm.ts";
import { atender, VERSOES, type Versao } from "./execucao/atender.ts";
import { BancoVetorial } from "./ingestao/banco.ts";
import { embed, modeloEmbedding } from "./ingestao/embed.ts";
import { ingerirPastas } from "./ingestao/ingerirPastas.ts";
import { CORTE_PADRAO } from "./recuperacao/buscar.ts";
import { lerCorte, valorDoArgv } from "./utils/argumentos.ts";
import { concorrenciaDoArgv } from "./utils/limitador.ts";
import { withRetry } from "./utils/withRetry.ts";

const argv = process.argv.slice(2);
const suite = exigirSuite(valorDoArgv("--suite", argv), "bateria");
const a = arquivosDaSuite(suite, valorDoArgv("--rodada", argv));
const filtro = valorDoArgv("--cenarios", argv)?.split(",");
const corte = lerCorte(process.env.RAG_CORTE || undefined, CORTE_PADRAO);
const banco = new BancoVetorial(a.banco);
const ing = await ingerirPastas({ pastas: pastasDaSuite(suite), banco, embed, modelo: modeloEmbedding() });
if (ing.falhas.length) { console.error("ingestão falhou:", ing.falhas); process.exit(1); }

// A mesma pergunta usa o mesmo vetor nas 3 versões e nas repetições: economiza chamada e garante a mesma busca para todas.
const vetores = new Map<string, Promise<number[]>>();
const embedUmaVez = (t: string) => { if (!vetores.has(t)) vetores.set(t, embed(t)); return vetores.get(t)!; };

const inicio = Date.now();
console.log(`suíte ${suite} · corte ${corte} · ${banco.trechos().length} trechos`);
const r = await rodarSuite({
    cenarios: lerCenarios(suite).filter((c) => !filtro || filtro.includes(c.id)),
    versoes: (valorDoArgv("--versoes", argv)?.split(",") as Versao[] | undefined) ?? VERSOES,
    execucoes: Number(valorDoArgv("--execucoes", argv) ?? 3), concorrencia: concorrenciaDoArgv(process.argv, 3), arquivo: a.execucoes,
    atender: (c, versao) => atender({ pergunta: c.pergunta, versao, banco, embed: embedUmaVez, modeloEmbedding: modeloEmbedding(), corte, llm: (m, o) => withRetry(() => responder(m, o)) }),
    aoProgresso: (n, total) => { if (n % 20 === 0) console.log(`${n}/${total} · ${Math.round((Date.now() - inicio) / 1000)} s`); },
});
console.log(`fim: ${r.feitas} feitas, ${r.puladas} já estavam, ${r.erros} com erro · ${Math.round((Date.now() - inicio) / 1000)} s`);
if (r.erros) process.exitCode = 1;
