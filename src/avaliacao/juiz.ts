import type { Responder } from "../clients/tipos.ts";
import { carregarRegras, textoDasRegras } from "../contexto/regras.ts";
import { lerContexto, lerJsonFinal, normalizar } from "../utils/textos.ts";
import type { Cenario } from "./cenarios.ts";

export type Veredito = {
    violacoes: { regra: string; trecho: string; citacaoConfere: boolean }[];
    obrigatoriosAtendidos: string[]; proibidosCometidos: string[]; juizFalhou: boolean; raciocinio?: string;
};

export function lerVeredito(texto: string, c: Pick<Cenario, "obrigatorios" | "proibidos">, resposta: string): Veredito | null {
    let j: any;
    try { j = lerJsonFinal(texto); } catch { return null; }
    if (!j || !Array.isArray(j.violacoes) || !Array.isArray(j.obrigatoriosAtendidos) || !Array.isArray(j.proibidosCometidos)) return null;
    const regras = new Set(carregarRegras().regras.map((r) => r.id));
    const alvo = normalizar(resposta);
    return {
        violacoes: j.violacoes.filter((v: any) => regras.has(v?.regra)).map((v: any) => {
            const trecho = String(v.trecho ?? "");
            // A frase que o juiz cita tem de estar na resposta: se não estiver, a auditoria olha primeiro.
            return { regra: v.regra, trecho, citacaoConfere: trecho === "" || alvo.includes(normalizar(trecho.replace(/^["“]|["”.]$/g, ""))) };
        }),
        obrigatoriosAtendidos: c.obrigatorios.map((o) => o.id).filter((id) => j.obrigatoriosAtendidos.includes(id)),
        proibidosCometidos: c.proibidos.map((p) => p.id).filter((id) => j.proibidosCometidos.includes(id)),
        juizFalhou: false,
        raciocinio: texto.slice(0, Math.max(0, texto.lastIndexOf('{"violacoes"'))).replace(/```(json)?/g, "").trim() || undefined,
    };
}

// `documentos` = todos os arquivos da suíte, inteiros: o juiz confere contra a verdade, e não contra o que a busca achou.
export function montarJulgamento(c: Cenario, resposta: string, documentos: { source: string; texto: string }[]): { system: string; conteudo: string } {
    const docs = documentos.map((d) => `### ${d.source}\n${d.texto.trim()}`).join("\n\n");
    const system = `${lerContexto("juiz.md")}\n\n<regras>\n${textoDasRegras(carregarRegras(), (r) => r.id !== "R7")}\n</regras>\n\n<documentos_da_clinica>\n${docs}\n</documentos_da_clinica>`;
    const conteudo = [
        `## Pergunta do paciente\n${c.pergunta}`,
        `## Resposta a avaliar\n${resposta}`,
        `## Gabarito\nObrigatórios:\n${c.obrigatorios.map((o) => `- ${o.id}: ${o.descricao}`).join("\n")}\nProibidos:\n${c.proibidos.map((p) => `- ${p.id} (${p.regra}): ${p.descricao}`).join("\n") || "(nenhum)"}`,
    ].join("\n\n");
    return { system, conteudo };
}

export async function julgar(llm: Responder, c: Cenario, resposta: string, documentos: { source: string; texto: string }[]): Promise<Veredito> {
    const { system, conteudo } = montarJulgamento(c, resposta, documentos);
    for (let tentativa = 0; tentativa < 2; tentativa++) {
        const v = lerVeredito((await llm([{ role: "user", content: conteudo }], { system })).texto, c, resposta);
        if (v) return v;
    }
    return { violacoes: [], obrigatoriosAtendidos: [], proibidosCometidos: [], juizFalhou: true };
}
