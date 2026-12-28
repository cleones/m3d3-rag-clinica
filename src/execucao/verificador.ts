import type { Responder } from "../clients/tipos.ts";
import { blocoDeDados, preencher, type TrechoDoContexto } from "../contexto/montarContexto.ts";
import { carregarRegras, textoDasRegras } from "../contexto/regras.ts";
import { lerContexto, lerJsonFinal } from "../utils/textos.ts";
import type { Violacao } from "./validador.ts";

// Violação de sentido: um segundo olhar do modelo, que só recebe as regras e a resposta pronta, sem a tarefa de agradar
// quem perguntou. null = não deu para ler a conferência.
export function lerVerificacao(texto: string): Violacao[] | null {
    let j: { violacoes?: unknown };
    try { j = lerJsonFinal(texto) as { violacoes?: unknown }; } catch { return null; }
    if (!j || !Array.isArray(j.violacoes)) return null;
    const ids = new Set(carregarRegras().regras.map((r) => r.id));
    return j.violacoes
        .filter((v): v is Violacao => typeof v?.regra === "string" && ids.has(v.regra))
        .map((v) => ({ regra: v.regra, motivo: String(v.motivo ?? "") }));
}

export async function verificar(llm: Responder, p: { pergunta: string; trechos: TrechoDoContexto[]; resposta: string; suspeitos: string[] }): Promise<Violacao[] | null> {
    const politica = carregarRegras();
    // A R7 (aviso legal) fica de fora: quem garante é o código.
    const system = `${preencher(lerContexto("verificador.md"))}\n\n<regras>\n${textoDasRegras(politica, (r) => r.id !== "R7")}\n</regras>`;
    const pista = p.suspeitos.length ? `\n\nO código não achou nos trechos estes números da resposta: ${p.suspeitos.join(", ")}. Confira se vêm de conta simples; se não, é R5.` : "";
    const resposta = p.resposta.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const conteudo = `${blocoDeDados(p.pergunta, p.trechos)}\n\n<resposta_a_conferir>\n${resposta}\n</resposta_a_conferir>${pista}`;
    for (let tentativa = 0; tentativa < 2; tentativa++) {
        const v = lerVerificacao((await llm([{ role: "user", content: conteudo }], { system })).texto);
        if (v) return v;
    }
    return null;
}
