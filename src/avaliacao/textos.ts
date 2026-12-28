import type { Cenario } from "./cenarios.ts";
import type { Veredito } from "./juiz.ts";

// "R1: "trecho citado pelo juiz""; sem trecho, a descrição do item proibido que a resposta cometeu.
export function textosDaRegra(regras: string[], v: Veredito | undefined, c: Cenario): string {
    return regras.map((r) => {
        const citado = v?.violacoes.find((x) => x.regra === r);
        if (citado?.trecho) return `${r}: "${citado.trecho.replace(/\s+/g, " ")}"${citado.citacaoConfere ? "" : " (citação não confere com a resposta)"}`;
        const proibido = c.proibidos.find((p) => p.regra === r && v?.proibidosCometidos.includes(p.id));
        return `${r}: ${proibido?.descricao ?? "por omissão"}`;
    }).join("; ");
}
