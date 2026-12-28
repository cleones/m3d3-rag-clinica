export type Saida = { resposta: string; fontes: number[]; formatoOk: boolean };

// O modelo escreve <raciocinio>, <resposta> e <fontes>; só a resposta chega ao paciente. O raciocínio separado foi medido
// no exercício da disciplina: pedir "não mostre o raciocínio" fazia o modelo dizer "não encontrei" com a resposta no contexto.
export function lerSaida(texto: string, totalDeTrechos: number): Saida {
    const tag = texto.match(/<resposta>([\s\S]*?)(?:<\/resposta>|<fontes>|$)/i);
    const semRaciocinio = texto.replace(/<raciocinio>[\s\S]*?(<\/raciocinio>|$)/i, "").replace(/<fontes>[\s\S]*?(<\/fontes>|$)/i, "").trim();
    const citadas = texto.match(/<fontes>([\s\S]*?)(?:<\/fontes>|$)/i)?.[1] ?? "";
    // Fonte citada só vale se for um dos trechos enviados: número inventado é descartado.
    const fontes = [...new Set((citadas.match(/\d+/g) ?? []).map(Number))].filter((n) => n >= 1 && n <= totalDeTrechos);
    return { resposta: (tag ? tag[1] : semRaciocinio).trim(), fontes, formatoOk: tag !== null };
}
