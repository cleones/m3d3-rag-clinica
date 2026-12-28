// Notas da busca: cosseno (sentido), palavra-chave (termo exato) e a híbrida (mistura das duas).

export function cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) throw new Error(`vetores de dimensões diferentes (${a.length} e ${b.length}): o modelo de embedding é o mesmo?`);
    let produto = 0, normaA = 0, normaB = 0;
    for (let i = 0; i < a.length; i++) {
        produto += a[i] * b[i];
        normaA += a[i] * a[i];
        normaB += b[i] * b[i];
    }
    return normaA === 0 || normaB === 0 ? 0 : produto / (Math.sqrt(normaA) * Math.sqrt(normaB));
}

// Palavras de ligação com 3 letras ou mais. As de 1 e 2 letras já saem pelo tamanho.
const VAZIAS = new Set(["que", "com", "para", "por", "uma", "uns", "dos", "das", "nos", "nas", "aos", "pelo", "pela", "sem", "mais", "mas", "isso", "esse", "essa", "este", "esta", "meu", "minha", "seu", "sua", "voce", "voces", "nao", "sim", "tem", "ter", "ser", "sao", "foi", "qual", "quais", "como"]);

export const semAcento = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function palavrasDe(texto: string): string[] {
    return (semAcento(texto).match(/[a-z0-9]{3,}/g) ?? []).filter((p) => !VAZIAS.has(p));
}

// "consultas" e "consulta", "convênios" e "convenio": sem o plural, comparadas pelas 6 primeiras letras.
const radical = (p: string) => (p.length > 3 && p.endsWith("s") ? p.slice(0, -1) : p).slice(0, 6);

// Fração das palavras da pergunta que aparecem no trecho.
export function keywordScore(pergunta: string, trecho: string): number {
    const daPergunta = [...new Set(palavrasDe(pergunta).map(radical))];
    if (daPergunta.length === 0) return 0;
    const doTrecho = new Set(palavrasDe(trecho).map(radical));
    return daPergunta.filter((p) => doTrecho.has(p)).length / daPergunta.length;
}

export const ALFA = 0.7;

export function hybridScore(cosseno: number, palavras: number, alfa = ALFA): number {
    return alfa * cosseno + (1 - alfa) * palavras;
}
