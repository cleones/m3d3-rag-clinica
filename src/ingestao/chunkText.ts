// Corta o texto em trechos de até `tamanho` caracteres, com sobreposição, de preferência em fim de frase.
// Na aula o corte é seco, a cada 500 caracteres. Isso parte palavra ("jejum de 12 ho" / "ras") e, pior, parte frase:
// "não exige encaminhamento no atendimento" / "particular" virou "não exige encaminhamento" na resposta (docs/ajustes-d.md, D07).
export function chunkText(texto: string, tamanho = 500, sobreposicao = 100): string[] {
    if (sobreposicao >= tamanho) throw new Error(`a sobreposição (${sobreposicao}) precisa ser menor que o tamanho (${tamanho})`);
    const t = texto.trim();
    const trechos: string[] = [];
    let inicio = 0;
    while (inicio < t.length) {
        let fim = Math.min(inicio + tamanho, t.length);
        let limite = ehEspaco;
        if (fim < t.length) {
            // Na ordem: quebra de linha (o parágrafo leva o sujeito junto), fim de frase, espaço. As duas primeiras só na segunda
            // metade: antes disso o trecho ficaria curto demais. Palavra maior que o tamanho: corta seco mesmo.
            const metade = inicio + Math.ceil(tamanho / 2);
            for (const [de, serve] of [[metade, fimDeLinha], [metade, fimDeFrase], [inicio + 1, ehEspaco]] as const) {
                const corte = ultimo(t, de, fim, serve);
                if (corte > 0) { fim = corte; limite = serve; break; }
            }
        }
        trechos.push(t.slice(inicio, fim).trim());
        if (fim >= t.length) break;
        // Volta a sobreposição e avança até o mesmo tipo de limite em que cortou; sem nenhum, começa onde o anterior parou.
        // `inicio` sempre cresce, então o laço termina.
        let proximo = Math.max(fim - sobreposicao, inicio + 1);
        while (proximo < fim && !limite(t, proximo) && !(limite === ehEspaco && ehEspaco(t, proximo - 1))) proximo++;
        inicio = proximo;
        while (inicio < t.length && ehEspaco(t, inicio)) inicio++;
    }
    return trechos.filter((x) => x.length > 0);
}

const ehEspaco = (t: string, i: number) => /\s/.test(t[i]);
const fimDeLinha = (t: string, i: number) => t[i] === "\n";
// Espaço depois de . ! ? ; ("1.855" não tem espaço, então não conta).
const fimDeFrase = (t: string, i: number) => ehEspaco(t, i) && /[.!?;]/.test(t[i - 1]);

function ultimo(t: string, de: number, ate: number, serve: (t: string, i: number) => boolean): number {
    for (let i = ate; i >= de; i--) if (serve(t, i)) return i;
    return -1;
}
