import type { TrechoPontuado } from "./buscar.ts";

const br = (x: number, casas: number) => x.toFixed(casas).replace(".", ",");
const MAX = 150;

function linha(t: TrechoPontuado): string {
    const texto = t.chunk.replace(/\s+/g, " ").trim();
    return `${t.source} · cosseno ${br(t.cosseno, 3)} · palavras ${br(t.palavras, 2)} · híbrida ${br(t.hibrida, 3)}\n     ${texto.slice(0, MAX)}${texto.length > MAX ? "..." : ""}`;
}

export function textoDebug(p: { corte: number; aceitos: TrechoPontuado[]; descartados: TrechoPontuado[]; etapas: { nome: string; detalhe: string }[] }): string {
    const l = [`---------- debug · corte ${br(p.corte, 2)} (sobre o cosseno; a híbrida ordena) ----------`];
    if (p.aceitos.length === 0) l.push("nenhum trecho passou do corte");
    p.aceitos.forEach((t, i) => l.push(`  ${i + 1}. ${linha(t)}`));
    const perto = [...p.descartados].sort((a, b) => b.cosseno - a.cosseno).slice(0, 3);
    if (perto.length) l.push("descartados mais próximos:", ...perto.map((t) => `   - ${linha(t)}`));
    if (p.etapas.length) l.push("etapas:", ...p.etapas.map((e) => `   ${e.nome}: ${e.detalhe}`));
    return l.join("\n");
}
