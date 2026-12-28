// Embedding falso e determinístico: conta palavras num vetor pequeno. Textos parecidos ficam próximos.
import { palavrasDe } from "../../src/recuperacao/pontuacao.ts";

const DIM = 64;
const posicao = (p: string) => [...p].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % DIM;

export function criarEmbedFalso(opcoes: { falharEm?: (texto: string) => boolean } = {}) {
    const chamadas: string[] = [];
    const embed = async (texto: string): Promise<number[]> => {
        chamadas.push(texto);
        if (opcoes.falharEm?.(texto)) throw new Error("embedding fora do ar");
        const v = new Array<number>(DIM).fill(0);
        for (const p of palavrasDe(texto)) v[posicao(p)] += 1;
        return v;
    };
    return { embed, chamadas };
}
