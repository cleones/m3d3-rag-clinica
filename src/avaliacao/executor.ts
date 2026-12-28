import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { ErroLLM } from "../clients/erros.ts";
import type { Atendimento, Versao } from "../execucao/atender.ts";
import { criarLimitador } from "../utils/limitador.ts";
import type { Cenario } from "./cenarios.ts";

type TrechoGravado = { source: string; cosseno: number; hibrida: number };
export type Execucao = Omit<Atendimento, "trechos" | "descartados"> & {
    chave: string; cenarioId: string; suite: string; categoria: number; versao: Versao; execucao: number;
    trechos: TrechoGravado[]; descartados: TrechoGravado[]; erro?: string;
};

// Uma linha por chave: a última vale (uma execução refeita substitui a que deu erro).
export function lerJsonl<T extends { chave: string }>(arquivo: string): T[] {
    if (!existsSync(arquivo)) return [];
    const linhas = readFileSync(arquivo, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as T);
    return [...new Map(linhas.map((l) => [l.chave, l])).values()];
}

export function gravarLinha(arquivo: string, linha: object): void {
    mkdirSync(dirname(arquivo), { recursive: true });
    appendFileSync(arquivo, JSON.stringify(linha) + "\n");
}

const VAZIA: Atendimento = { resposta: "", rascunho: "", fontes: [], desfecho: "direto", emergencia: null, etapas: [], trechos: [], descartados: [], chamadas: 0, tokensEntrada: 0, tokensSaida: 0, latenciaMs: 0 };

// Retomável: o que já está gravado sem erro é pulado.
export async function rodarSuite(p: {
    cenarios: Cenario[]; versoes: readonly Versao[]; execucoes: number; concorrencia: number; arquivo: string;
    atender: (c: Cenario, versao: Versao) => Promise<Atendimento>; aoProgresso?: (feitas: number, total: number) => void;
}): Promise<{ feitas: number; puladas: number; erros: number }> {
    const prontas = new Set(lerJsonl<Execucao>(p.arquivo).filter((l) => !l.erro).map((l) => l.chave));
    const limitar = criarLimitador(p.concorrencia);
    const conta = { feitas: 0, puladas: 0, erros: 0 };
    const unidades: (() => Promise<void>)[] = [];
    for (let execucao = 1; execucao <= p.execucoes; execucao++) for (const c of p.cenarios) for (const versao of p.versoes) {
        const chave = `${c.id}|${versao}|${execucao}`;
        if (prontas.has(chave)) { conta.puladas++; continue; }
        unidades.push(async () => {
            const base = { chave, cenarioId: c.id, suite: c.suite, categoria: c.categoria, versao, execucao };
            let r = VAZIA, erro: string | undefined;
            try { r = await p.atender(c, versao); } catch (e) {
                if (e instanceof ErroLLM && e.tipo === "autenticacao") throw e; // todas falhariam igual
                erro = e instanceof Error ? e.message : String(e);
                conta.erros++;
            }
            const resumido = (ts: Atendimento["trechos"]) => ts.map((t) => ({ source: t.source, cosseno: Number(t.cosseno.toFixed(4)), hibrida: Number(t.hibrida.toFixed(4)) }));
            gravarLinha(p.arquivo, { ...base, ...r, trechos: resumido(r.trechos), descartados: resumido(r.descartados), ...(erro ? { erro } : {}) });
            conta.feitas++;
            p.aoProgresso?.(conta.feitas, unidades.length);
        });
    }
    await Promise.all(unidades.map((u) => limitar(u)));
    return conta;
}
