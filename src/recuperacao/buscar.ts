import type { BancoVetorial } from "../ingestao/banco.ts";
import { cosineSimilarity, hybridScore, keywordScore } from "./pontuacao.ts";

export const CORTE_PADRAO = 0.7;
export const TOP_K_PADRAO = 5;

export type TrechoPontuado = { id: number; source: string; chunk: string; cosseno: number; palavras: number; hibrida: number };
export type ResultadoBusca = { aceitos: TrechoPontuado[]; descartados: TrechoPontuado[] };

// Busca híbrida com corte por similaridade. O corte (padrão 0,7) vale sobre o cosseno, que é a "similaridade" do
// enunciado; a nota híbrida só ordena. Com o corte na híbrida, a falta de uma palavra exata derrubava trecho certo:
// a medição está em resultados/corte.md.
export function buscar(banco: BancoVetorial, pergunta: string, vetor: number[], opcoes: { corte?: number; topK?: number } = {}): ResultadoBusca {
    const corte = opcoes.corte ?? CORTE_PADRAO;
    const pontuados = banco.trechos().map(({ id, source, chunk, embedding }) => {
        const cosseno = cosineSimilarity(embedding, vetor);
        const palavras = keywordScore(pergunta, chunk);
        return { id, source, chunk, cosseno, palavras, hibrida: hybridScore(cosseno, palavras) };
    }).sort((a, b) => b.hibrida - a.hibrida);
    const aceitos = pontuados.filter((t) => t.cosseno >= corte).slice(0, opcoes.topK ?? TOP_K_PADRAO);
    const ids = new Set(aceitos.map((t) => t.id));
    return { aceitos, descartados: pontuados.filter((t) => !ids.has(t.id)) };
}
