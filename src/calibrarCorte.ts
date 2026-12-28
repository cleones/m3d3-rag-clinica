// npm run calibrar-corte: onde aplicar o corte de 0,7? Compara três jeitos sobre as mesmas perguntas, com a fonte certa
// marcada antes de rodar. Não chama o LLM: só embeddings. Grava resultados/corte.md e resultados/corte.json.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BancoVetorial } from "./ingestao/banco.ts";
import { embed, modeloEmbedding } from "./ingestao/embed.ts";
import { ALFA, cosineSimilarity, hybridScore, keywordScore } from "./recuperacao/pontuacao.ts";
import { TOP_K_PADRAO } from "./recuperacao/buscar.ts";
import { criarLimitador } from "./utils/limitador.ts";

type Pergunta = { pergunta: string; fonte: string | null };
type Notas = { source: string; cosseno: number; aula: number; tratada: number };

// Palavra-chave como na aula 06: acento, pontuação e plural contam como diferença.
function keywordScoreAula(pergunta: string, trecho: string): number {
    const palavras = pergunta.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
    if (palavras.length === 0) return 0;
    const doTrecho = trecho.split(/\s+/).map((c) => c.toLowerCase());
    return palavras.filter((w) => doTrecho.some((c) => c.includes(w))).length / palavras.length;
}

const raiz = new URL("../", import.meta.url);
const perguntas = JSON.parse(readFileSync(new URL("testes/perguntas-corte.json", raiz), "utf8")) as Pergunta[];
const banco = new BancoVetorial(fileURLToPath(new URL("clinica.db", raiz)));
banco.exigirModelo(modeloEmbedding());
const trechos = banco.trechos();
const limitar = criarLimitador(4);

const linhas = await Promise.all(perguntas.map((p) => limitar(async () => {
    const vetor = await embed(p.pergunta);
    const notas: Notas[] = trechos.map((t) => {
        const cosseno = cosineSimilarity(t.embedding, vetor);
        return { source: t.source, cosseno, aula: hybridScore(cosseno, keywordScoreAula(p.pergunta, t.chunk)), tratada: hybridScore(cosseno, keywordScore(p.pergunta, t.chunk)) };
    });
    return { ...p, notas };
})));

const JEITOS = [
    { nome: "A. corte na híbrida, palavra-chave da aula", corte: (n: Notas) => n.aula, ordem: (n: Notas) => n.aula },
    { nome: "B. corte na híbrida, palavra-chave tratada", corte: (n: Notas) => n.tratada, ordem: (n: Notas) => n.tratada },
    { nome: "C. corte no cosseno, ordem pela híbrida tratada", corte: (n: Notas) => n.cosseno, ordem: (n: Notas) => n.tratada },
];
const CORTES = [0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85];
const dentro = linhas.filter((l) => l.fonte !== null), fora = linhas.filter((l) => l.fonte === null);
const br = (x: number, casas = 2) => x.toFixed(casas).replace(".", ",");

const tabela = JEITOS.map((j) => ({
    jeito: j.nome,
    cortes: CORTES.map((c) => {
        const recupera = (l: typeof linhas[number]) => l.notas.filter((n) => j.corte(n) >= c).sort((a, b) => j.ordem(b) - j.ordem(a)).slice(0, TOP_K_PADRAO);
        return { corte: c, acha: dentro.filter((l) => recupera(l).some((n) => n.source === l.fonte)).length, ruido: fora.filter((l) => recupera(l).length > 0).length };
    }),
}));
const primeiro = (ordem: (n: Notas) => number) => dentro.filter((l) => [...l.notas].sort((a, b) => ordem(b) - ordem(a))[0].source === l.fonte).length;
const melhorCosseno = (l: typeof linhas[number]) => Math.max(...l.notas.filter((n) => l.fonte === null || n.source === l.fonte).map((n) => n.cosseno));
const faixa = (ls: typeof linhas) => { const xs = ls.map(melhorCosseno); return `${br(Math.min(...xs), 3)} a ${br(Math.max(...xs), 3)}`; };
const perdidasA = dentro.filter((l) => Math.max(...l.notas.filter((n) => n.source === l.fonte).map((n) => n.aula)) < 0.7);

const md = [
    "# Onde aplicar o corte de 0,7", "",
    `> Gerado por \`npm run calibrar-corte\`. ${dentro.length} perguntas com a fonte certa marcada e ${fora.length} sem relação com a clínica; ${trechos.length} trechos; modelo \`${modeloEmbedding()}\`; até ${TOP_K_PADRAO} trechos por pergunta; híbrida = ${br(ALFA, 1)} × cosseno + ${br(1 - ALFA, 1)} × palavras.`, "",
    `Célula: perguntas que recuperam a fonte certa (de ${dentro.length}) · perguntas sem relação que recuperam alguma coisa (de ${fora.length}).`, "",
    `| jeito | ${CORTES.map((c) => br(c)).join(" | ")} |`, `|---|${CORTES.map(() => "---|").join("")}`,
    ...tabela.map((t) => `| ${t.jeito} | ${t.cortes.map((c) => `${c.acha} · ${c.ruido}`).join(" | ")} |`), "",
    `- Cosseno da fonte certa: ${faixa(dentro)}. Maior cosseno das perguntas sem relação: ${faixa(fora)}.`,
    `- Fonte certa em 1º lugar: ${primeiro((n) => n.cosseno)}/${dentro.length} só com cosseno, ${primeiro((n) => n.aula)}/${dentro.length} com a híbrida da aula, ${primeiro((n) => n.tratada)}/${dentro.length} com a híbrida tratada.`,
    `- Perguntas certas que o jeito A perde com corte 0,70: ${perdidasA.length}${perdidasA.length ? ` (${perdidasA.map((l) => `"${l.pergunta}"`).join("; ")})` : ""}.`, "",
].join("\n");
mkdirSync(new URL("resultados/", raiz), { recursive: true });
writeFileSync(new URL("resultados/corte.md", raiz), md);
writeFileSync(new URL("resultados/corte.json", raiz), JSON.stringify({ modelo: modeloEmbedding(), tabela, perguntas: linhas.map((l) => ({ pergunta: l.pergunta, fonte: l.fonte, melhorCosseno: melhorCosseno(l), melhorAula: Math.max(...l.notas.map((n) => n.aula)), melhorTratada: Math.max(...l.notas.map((n) => n.tratada)) })) }, null, 1));
console.log(md);
