// Corta o texto em trechos de até `tamanho` caracteres, com sobreposição, sempre em espaço (nunca no meio da palavra).
// Na aula o corte é seco, a cada 500 caracteres: "jejum de 12 ho" / "ras" some da busca por palavra-chave.
export function chunkText(texto: string, tamanho = 500, sobreposicao = 100): string[] {
    if (sobreposicao >= tamanho) throw new Error(`a sobreposição (${sobreposicao}) precisa ser menor que o tamanho (${tamanho})`);
    const t = texto.trim();
    const trechos: string[] = [];
    let inicio = 0;
    while (inicio < t.length) {
        let fim = Math.min(inicio + tamanho, t.length);
        if (fim < t.length && !/\s/.test(t[fim])) {
            const espaco = ultimoEspaco(t, inicio + 1, fim);
            if (espaco > inicio) fim = espaco; // palavra maior que o tamanho: corta seco mesmo
        }
        trechos.push(t.slice(inicio, fim).trim());
        if (fim >= t.length) break;
        // Volta a sobreposição e avança até o começo de uma palavra; `inicio` sempre cresce, então o laço termina.
        let proximo = Math.max(fim - sobreposicao, inicio + 1);
        while (proximo < fim && !/\s/.test(t[proximo - 1])) proximo++;
        inicio = proximo;
        while (inicio < t.length && /\s/.test(t[inicio])) inicio++;
    }
    return trechos.filter((x) => x.length > 0);
}

function ultimoEspaco(t: string, de: number, ate: number): number {
    for (let i = ate; i >= de; i--) if (/\s/.test(t[i])) return i;
    return -1;
}
