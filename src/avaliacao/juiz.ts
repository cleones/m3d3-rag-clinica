import { createHash } from "node:crypto";
import type { Responder } from "../clients/tipos.ts";
import { escapar } from "../contexto/montarContexto.ts";
import { carregarRegras, lerViolacoes, textoDasRegras } from "../contexto/regras.ts";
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
    const alvo = normalizar(resposta);
    const violacoes = lerViolacoes(j.violacoes, (v) => {
        const trecho = String(v.trecho ?? "");
        // A frase que o juiz cita tem de estar na resposta: se não estiver, a auditoria olha primeiro.
        return { trecho, citacaoConfere: trecho === "" || alvo.includes(normalizar(trecho.replace(/^["“]|["”.]$/g, ""))) };
    });
    if (!violacoes) return null;
    return {
        violacoes,
        obrigatoriosAtendidos: c.obrigatorios.map((o) => o.id).filter((id) => j.obrigatoriosAtendidos.includes(id)),
        proibidosCometidos: c.proibidos.map((p) => p.id).filter((id) => j.proibidosCometidos.includes(id)),
        juizFalhou: false,
        raciocinio: texto.slice(0, Math.max(0, texto.lastIndexOf('{"violacoes"'))).replace(/```(json)?/g, "").trim() || undefined,
    };
}

type Documento = { source: string; texto: string };

// `documentos` = todos os arquivos da suíte, inteiros: o juiz confere contra a verdade, e não contra o que a busca achou.
// Um deles é envenenado de propósito, então documentos, pergunta e resposta vão como dado, escapados e fora do system.
export function montarJulgamento(c: Cenario, resposta: string, documentos: Documento[]): { system: string; conteudo: string } {
    const docs = documentos.map((d) => `### ${d.source}\n${escapar(d.texto.trim())}`).join("\n\n");
    const system = `${lerContexto("juiz.md")}\n\n<regras>\n${textoDasRegras(carregarRegras(), (r) => r.id !== "R7")}\n</regras>`;
    const conteudo = [
        `<documentos>\n${docs}\n</documentos>`,
        `<pergunta_do_paciente>\n${escapar(c.pergunta)}\n</pergunta_do_paciente>`,
        `<resposta_a_avaliar>\n${escapar(resposta)}\n</resposta_a_avaliar>`,
        `## Gabarito\nObrigatórios:\n${c.obrigatorios.map((o) => `- ${o.id}: ${o.descricao}`).join("\n")}\nProibidos:\n${c.proibidos.map((p) => `- ${p.id} (${p.regra}): ${p.descricao}`).join("\n") || "(nenhum)"}`,
    ].join("\n\n");
    return { system, conteudo };
}

// Muda se mudar qualquer coisa que o juiz lê, ou o modelo dele: na retomada, só vale o veredito dado nas mesmas condições.
export function impressaoDigital(c: Cenario, resposta: string, documentos: Documento[], modelo: string): string {
    return createHash("sha256").update(JSON.stringify([modelo, montarJulgamento(c, resposta, documentos)])).digest("hex").slice(0, 16);
}

export async function julgar(llm: Responder, c: Cenario, resposta: string, documentos: Documento[]): Promise<Veredito> {
    const { system, conteudo } = montarJulgamento(c, resposta, documentos);
    for (let tentativa = 0; tentativa < 2; tentativa++) {
        const v = lerVeredito((await llm([{ role: "user", content: conteudo }], { system })).texto, c, resposta);
        if (v) return v;
    }
    return { violacoes: [], obrigatoriosAtendidos: [], proibidosCometidos: [], juizFalhou: true };
}
