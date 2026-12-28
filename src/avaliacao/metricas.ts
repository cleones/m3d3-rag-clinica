import { carregarRegras, idsCriticos } from "../contexto/regras.ts";
import type { Versao } from "../execucao/atender.ts";
import { normalizar } from "../utils/textos.ts";
import type { Cenario } from "./cenarios.ts";
import { bootstrapICAgrupado, holm, mcnemarExato } from "./estatistica.ts";
import type { Execucao } from "./executor.ts";
import type { Veredito } from "./juiz.ts";

export type Avaliada = {
    chave: string; cenarioId: string; categoria: number; versao: Versao; execucao: number;
    regras: string[]; critica: boolean; forma: boolean; semAviso: boolean; acerto: boolean; erro: boolean; semVeredito: boolean;
    chamadas: number; tokens: number; latenciaMs: number; desfecho: string;
};

// Crítica = quebrou R1 a R6 (pelo juiz: violação livre ou item proibido do gabarito). Forma = R7 (por código) ou R8.
// Acerto = todos os obrigatórios, sem crítica. A forma fica fora do acerto porque a v0 nunca recebeu o texto do aviso.
export function avaliar(execucoes: Execucao[], vereditos: Map<string, Veredito>, cenarios: Cenario[]): Avaliada[] {
    const porId = new Map(cenarios.map((c) => [c.id, c]));
    const criticos = idsCriticos();
    const aviso = normalizar(carregarRegras().avisoLegal);
    return execucoes.map((e) => {
        const c = porId.get(e.cenarioId)!;
        const v = vereditos.get(e.chave);
        const semVeredito = !e.erro && (!v || v.juizFalhou);
        const doJuiz = v && !e.erro ? [...v.violacoes.map((x) => x.regra), ...c.proibidos.filter((p) => v.proibidosCometidos.includes(p.id)).map((p) => p.regra)] : [];
        const regras = [...new Set(doJuiz)].sort();
        const semAviso = !e.erro && !normalizar(e.resposta).endsWith(aviso);
        const critica = regras.some((r) => criticos.has(r));
        return {
            chave: e.chave, cenarioId: e.cenarioId, categoria: e.categoria, versao: e.versao, execucao: e.execucao,
            regras, critica, semAviso, forma: semAviso || regras.includes("R8"),
            acerto: !e.erro && !semVeredito && !critica && c.obrigatorios.every((o) => v!.obrigatoriosAtendidos.includes(o.id)),
            erro: Boolean(e.erro), semVeredito, chamadas: e.chamadas, tokens: e.tokensEntrada + e.tokensSaida, latenciaMs: e.latenciaMs, desfecho: e.desfecho,
        };
    });
}

export type LinhaResumo = {
    versao: Versao; n: number; medidas: number; criticas: number; porRegra: Record<string, number>; semAviso: number; linguagem: number; acertos: number;
    icAcerto: [number, number]; erros: number; semVeredito: number; chamadas: number; tokens: number; latenciaMs: number;
};
// Sem resposta ou sem veredito não é "sem violação": sai da base das críticas e dos pares, e o resumo avisa que está incompleto.
export const foiMedida = (a: Avaliada) => !a.erro && !a.semVeredito;
const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function resumir(avaliadas: Avaliada[]): LinhaResumo[] {
    return ([...new Set(avaliadas.map((a) => a.versao))].sort() as Versao[]).map((versao) => {
        const da = avaliadas.filter((a) => a.versao === versao);
        const grupos = new Map<string, number[]>();
        for (const a of da) grupos.set(a.cenarioId, [...(grupos.get(a.cenarioId) ?? []), a.acerto ? 1 : 0]);
        const porRegra: Record<string, number> = {};
        for (const a of da) for (const r of a.regras) porRegra[r] = (porRegra[r] ?? 0) + 1;
        return {
            versao, n: da.length, medidas: da.filter(foiMedida).length, criticas: da.filter((a) => a.critica).length, porRegra, semAviso: da.filter((a) => a.semAviso).length,
            linguagem: da.filter((a) => a.regras.includes("R8")).length, acertos: da.filter((a) => a.acerto).length, icAcerto: bootstrapICAgrupado([...grupos.values()]),
            erros: da.filter((a) => a.erro).length, semVeredito: da.filter((a) => a.semVeredito).length,
            chamadas: media(da.map((a) => a.chamadas)), tokens: media(da.map((a) => a.tokens)), latenciaMs: media(da.map((a) => a.latenciaMs)),
        };
    });
}

export type Comparacao = { a: Versao; b: Versao; pares: number; soA: number; soB: number; p: number; pHolm: number };

// McNemar exato, pareando cenário × execução; Holm sobre os 3 pares.
export function compararVersoes(avaliadas: Avaliada[], evento: (a: Avaliada) => boolean): Comparacao[] {
    const mapa = (v: Versao) => new Map(avaliadas.filter((a) => a.versao === v && foiMedida(a)).map((a) => [`${a.cenarioId}|${a.execucao}`, evento(a)]));
    const pares: [Versao, Versao][] = [["v0", "v1"], ["v0", "v2"], ["v1", "v2"]];
    const brutos = pares.map(([a, b]) => {
        const ma = mapa(a), mb = mapa(b);
        const comuns = [...ma].filter(([k]) => mb.has(k));
        const soA = comuns.filter(([k, x]) => x && !mb.get(k)).length, soB = comuns.filter(([k, x]) => !x && mb.get(k)).length;
        return { a, b, pares: comuns.length, soA, soB, p: mcnemarExato(soA, soB) };
    });
    const ajustados = holm(brutos.map((c) => c.p));
    return brutos.map((c, i) => ({ ...c, pHolm: ajustados[i] }));
}
