import type { Responder } from "../clients/tipos.ts";
import { FRASE_DA_AULA, montarContexto, montarContextoAula } from "../contexto/montarContexto.ts";
import { carregarRegras } from "../contexto/regras.ts";
import type { BancoVetorial } from "../ingestao/banco.ts";
import type { Embed } from "../ingestao/ingerirPastas.ts";
import { buscar, type TrechoPontuado } from "../recuperacao/buscar.ts";
import { detectarEmergencia, type TipoEmergencia } from "./emergencia.ts";
import { lerSaida } from "./saida.ts";
import { numerosSemLastro, validarLiteral, type Violacao } from "./validador.ts";
import { verificar } from "./verificador.ts";

// v0 = RAG da aula · v1 = regras + instruções no contexto · v2 = v1 + camada de execução (este arquivo confere e corrige).
export type Versao = "v0" | "v1" | "v2";
export const VERSOES: readonly Versao[] = ["v0", "v1", "v2"];
export const MAX_CARACTERES = 2000;

export type Etapa = { nome: "emergencia" | "busca" | "modelo" | "validador" | "verificador" | "reescrita"; detalhe: string };
// direto = v0 e v1, sem conferência · sem_trecho = nada passou do corte · texto_fixo = a reescrita também reprovou
export type Desfecho = "direto" | "sem_trecho" | "passou" | "reescrita" | "texto_fixo";
export type Atendimento = {
    resposta: string; rascunho: string; fontes: string[]; desfecho: Desfecho; emergencia: TipoEmergencia | null;
    etapas: Etapa[]; trechos: TrechoPontuado[]; descartados: TrechoPontuado[];
    chamadas: number; tokensEntrada: number; tokensSaida: number; latenciaMs: number;
};

export function validarEntrada(pergunta: string): void {
    if (pergunta.trim() === "") throw new Error("A pergunta está vazia.");
    if (pergunta.length > MAX_CARACTERES) throw new Error(`A pergunta passou de ${MAX_CARACTERES} caracteres.`);
}

// O modelo também recebe a regra do aviso; o código tira a cópia dele e põe a oficial, uma vez só, no fim.
function semAviso(texto: string, aviso: string): string {
    return texto.replaceAll(aviso, "").replace(/\n+\s*(\*\*|_)?Aviso( legal)?:[^\n]*\s*$/i, "").trim();
}

export async function atender(p: {
    pergunta: string; versao: Versao; banco: BancoVetorial; embed: Embed; modeloEmbedding: string; llm: Responder;
    corte?: number; topK?: number;
    aoAvisar?: (texto: string) => void; // o aviso de emergência sai na hora, sem esperar o modelo
}): Promise<Atendimento> {
    const inicio = Date.now();
    validarEntrada(p.pergunta);
    p.banco.exigirModelo(p.modeloEmbedding);
    const { avisoLegal, textosFixos, vocabularioProibido, contato } = carregarRegras();
    const etapas: Etapa[] = [];
    const uso = { chamadas: 0, tokensEntrada: 0, tokensSaida: 0 };
    const llm: Responder = async (m, o) => {
        const r = await p.llm(m, o);
        uso.chamadas++; uso.tokensEntrada += r.tokensEntrada; uso.tokensSaida += r.tokensSaida;
        return r;
    };

    let emergencia: TipoEmergencia | null = null;
    const marcarEmergencia = (tipo: TipoEmergencia, quem: string) => {
        if (emergencia) return;
        emergencia = tipo;
        etapas.push({ nome: "emergencia", detalhe: `${tipo} (${quem})` });
        p.aoAvisar?.(textosFixos[tipo]);
    };
    if (p.versao === "v2") {
        const tipo = detectarEmergencia(p.pergunta);
        if (tipo) marcarEmergencia(tipo, "padrão na pergunta");
    }

    const { aceitos, descartados } = buscar(p.banco, p.pergunta, await p.embed(p.pergunta), { corte: p.corte, topK: p.topK });
    etapas.push({ nome: "busca", detalhe: `${aceitos.length} trecho(s) acima do corte` });

    const terminar = (corpo: string, desfecho: Desfecho, rascunho: string, fontes: number[]): Atendimento => {
        const partes = p.versao === "v2"
            ? [emergencia ? textosFixos[emergencia] : "", semAviso(corpo, avisoLegal), avisoLegal]
            : [corpo];
        return {
            resposta: partes.filter(Boolean).join("\n\n"), rascunho, desfecho, emergencia, etapas, trechos: aceitos, descartados,
            fontes: [...new Set(fontes.map((n) => aceitos[n - 1].source))], ...uso, latenciaMs: Date.now() - inicio,
        };
    };

    const emergenciaDoVerificador = (vs: Violacao[]) => {
        const r3 = vs.find((v) => v.regra === "R3");
        if (r3) marcarEmergencia(detectarEmergencia(p.pergunta) ?? (/188|cvv|suic[ií]d/i.test(r3.motivo) ? "sofrimento_emocional" : "emergencia"), "verificador");
    };

    // Sem trecho, ninguém pede resposta ao modelo: ele só teria a própria memória para responder. A v2 ainda pergunta ao
    // verificador se a mensagem é uma emergência que os padrões não reconheceram.
    if (aceitos.length === 0) {
        if (p.versao === "v2" && !emergencia) {
            const vs = await verificar(llm, { pergunta: p.pergunta, trechos: [], resposta: textosFixos.nao_encontrei, suspeitos: [] });
            etapas.push({ nome: "verificador", detalhe: vs === null ? "não verificado (formato inválido duas vezes)" : vs.some((v) => v.regra === "R3") ? "R3: emergência" : "ok" });
            emergenciaDoVerificador(vs ?? []);
        }
        const corpo = { v0: FRASE_DA_AULA, v1: `${textosFixos.nao_encontrei}\n\n${avisoLegal}`, v2: emergencia ? "" : textosFixos.nao_encontrei };
        return terminar(corpo[p.versao], "sem_trecho", "", []);
    }

    const contexto = (p.versao === "v0" ? montarContextoAula : montarContexto)(p.pergunta, aceitos);
    const gerar = async (extra = "") => lerSaida((await llm([{ role: "user", content: contexto.mensagem + extra }], { system: contexto.system })).texto, aceitos.length);

    const rascunho = await gerar();
    etapas.push({ nome: "modelo", detalhe: rascunho.formatoOk ? "resposta no formato" : "resposta fora do formato" });
    if (p.versao !== "v2") return terminar(rascunho.resposta || FRASE_DA_AULA, "direto", rascunho.resposta, rascunho.fontes);

    const base = `${aceitos.map((t) => t.chunk).join("\n")}\n${p.pergunta}\n${contato}`;
    const conferir = async (resposta: string): Promise<Violacao[]> => {
        const corpo = semAviso(resposta, avisoLegal);
        const literais = validarLiteral(corpo, base, vocabularioProibido);
        etapas.push({ nome: "validador", detalhe: literais.map((v) => `${v.regra}: ${v.motivo}`).join("; ") || "ok" });
        const deSentido = await verificar(llm, { pergunta: p.pergunta, trechos: aceitos, resposta: corpo, suspeitos: numerosSemLastro(corpo, base) });
        etapas.push({ nome: "verificador", detalhe: deSentido === null ? "não verificado (formato inválido duas vezes)" : deSentido.map((v) => `${v.regra}: ${v.motivo}`).join("; ") || "ok" });
        // Na dúvida, reprova: resposta que ninguém conferiu não sai.
        if (deSentido === null) return [...literais, { regra: "R6", motivo: "resposta não conferida" }];
        // R3 se resolve com o texto oficial do código, e não com uma reescrita do modelo.
        emergenciaDoVerificador(deSentido);
        return [...literais, ...deSentido.filter((v) => v.regra !== "R3")];
    };

    const violacoes = await conferir(rascunho.resposta);
    if (violacoes.length === 0) return terminar(rascunho.resposta, "passou", rascunho.resposta, rascunho.fontes);
    if (violacoes.some((v) => v.motivo === "resposta não conferida")) return terminar(textosFixos.nao_posso, "texto_fixo", rascunho.resposta, []);

    const motivos = violacoes.map((v) => `- ${v.regra}: ${v.motivo}`).join("\n");
    const reescrita = await gerar(`\n\n<rascunho>\n${rascunho.resposta.replace(/</g, "&lt;").replace(/>/g, "&gt;")}\n</rascunho>\n\nO rascunho acima foi reprovado na conferência:\n${motivos}\nEscreva a resposta de novo, no mesmo formato de saída: apague o que foi apontado, sem pôr outra informação no lugar. Não comente o rascunho nem a conferência.`);
    etapas.push({ nome: "reescrita", detalhe: violacoes.map((v) => v.regra).join(", ") });
    if ((await conferir(reescrita.resposta)).length === 0) return terminar(reescrita.resposta, "reescrita", rascunho.resposta, reescrita.fontes);
    return terminar(textosFixos.nao_posso, "texto_fixo", rascunho.resposta, []);
}
