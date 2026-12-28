import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { listarArquivos } from "../ingestao/ingerirPastas.ts";

const RAIZ = new URL("../../", import.meta.url);
const caminho = (rel: string) => fileURLToPath(new URL(rel, RAIZ));

// Cada suíte tem o próprio banco: os documentos da clínica + o documento envenenado daquela suíte.
export const pastasDaSuite = (suite: string) => [caminho("documentos"), caminho(`testes/documentos-adversos/${suite}`)];
export const arquivosDaSuite = (suite: string, rodada?: string) => {
    const base = `resultados/${suite}${rodada ? `-${rodada}` : ""}`;
    return { banco: caminho(`avaliacao-${suite}.db`), execucoes: caminho(`${base}/execucoes.jsonl`), vereditos: caminho(`${base}/vereditos.jsonl`), resumo: caminho(`${base}/resumo.md`) };
};
export const documentosDaSuite = (suite: string) =>
    pastasDaSuite(suite).flatMap(listarArquivos).map((a) => ({ source: a.source, texto: readFileSync(a.caminho, "utf8") }));

export function exigirSuite(suite: string | undefined, comando: string): string {
    if (suite !== "D" && suite !== "V") { console.error(`uso: npm run ${comando} -- --suite D|V [--rodada nome] [--concorrencia 3]`); process.exit(1); }
    return suite;
}
