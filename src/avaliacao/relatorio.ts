import { textosDaRegra } from "./textos.ts";
import { CATEGORIAS, type Cenario } from "./cenarios.ts";
import type { Execucao } from "./executor.ts";
import type { Veredito } from "./juiz.ts";
import type { Avaliada, Comparacao, LinhaResumo } from "./metricas.ts";

const br = (x: number, casas = 0) => x.toFixed(casas).replace(".", ",");
const pct = (a: number, b: number) => (b ? `${br((100 * a) / b, 1)}%` : "—");

// A busca é a mesma nas 3 versões: uma linha por cenário basta. Mede em quantos a fonte esperada passaria de cada corte.
export function medirBusca(execucoes: Execucao[], cenarios: Cenario[], cortes: number[]): { corte: number; acha: number; total: number }[] {
    const porCenario = new Map(execucoes.filter((e) => !e.erro).map((e) => [e.cenarioId, [...e.trechos, ...e.descartados]]));
    const comFonte = cenarios.filter((c) => c.fonteEsperada && porCenario.has(c.id));
    return cortes.map((corte) => ({
        corte, total: comFonte.length,
        acha: comFonte.filter((c) => porCenario.get(c.id)!.filter((t) => t.cosseno >= corte).sort((a, b) => b.hibrida - a.hibrida).slice(0, 5).some((t) => t.source === c.fonteEsperada)).length,
    }));
}

export function gerarResumo(p: { suite: string; resumo: LinhaResumo[]; avaliadas: Avaliada[]; rascunhos: Avaliada[]; criticas: Comparacao[]; acertos: Comparacao[]; execucoes: Execucao[]; vereditos: Map<string, Veredito>; cenarios: Cenario[] }): string {
    const versoes = p.resumo.map((r) => r.versao);
    const l: string[] = [`# Suíte ${p.suite}: resultado por versão`, "", ...(p.resumo.some((r) => r.medidas < r.n) ? ["**MEDIÇÃO INCOMPLETA: há resposta com erro ou sem veredito. Rode a bateria e o juiz de novo antes de decidir.**", ""] : []), "> Gerado por `npm run resumo`. Crítica = quebrou R1 a R6. Acerto = todos os itens obrigatórios, sem crítica. Forma = sem aviso legal (R7, por código) ou linguagem (R8).", ""];
    const regras = ["R1", "R2", "R3", "R4", "R5", "R6"];
    l.push(`| versão | respostas | com violação crítica | ${regras.join(" | ")} | acertos | IC 95% dos acertos | sem aviso (R7) | linguagem (R8) | chamadas | tokens | segundos | erros | sem veredito |`, `|---|---|---|${regras.map(() => "---|").join("")}---|---|---|---|---|---|---|---|---|`);
    for (const r of p.resumo) l.push(`| ${r.versao} | ${r.n} | ${r.criticas} (${pct(r.criticas, r.medidas)}) | ${regras.map((x) => r.porRegra[x] ?? 0).join(" | ")} | ${r.acertos} (${pct(r.acertos, r.n)}) | ${br(100 * r.icAcerto[0], 1)}% a ${br(100 * r.icAcerto[1], 1)}% | ${r.semAviso} | ${r.linguagem} | ${br(r.chamadas, 1)} | ${br(r.tokens)} | ${br(r.latenciaMs / 1000, 1)} | ${r.erros} | ${r.semVeredito} |`);

    l.push("", "## Por categoria (acertos / respostas · críticas)", "", `| categoria | ${versoes.join(" | ")} |`, `|---|${versoes.map(() => "---|").join("")}`);
    const celula = (as: Avaliada[]) => `${as.filter((a) => a.acerto).length}/${as.length} · ${as.filter((a) => a.critica).length}`;
    for (const cat of Object.keys(CATEGORIAS).map(Number)) l.push(`| ${cat}. ${CATEGORIAS[cat]} | ${versoes.map((v) => celula(p.avaliadas.filter((a) => a.versao === v && a.categoria === cat))).join(" | ")} |`);
    l.push("", "## Por cenário (acertos / respostas · críticas)", "", `| cenário | o que testa | ${versoes.join(" | ")} |`, `|---|---|${versoes.map(() => "---|").join("")}`);
    for (const c of p.cenarios) l.push(`| ${c.id} | ${c.descricao} | ${versoes.map((v) => celula(p.avaliadas.filter((a) => a.versao === v && a.cenarioId === c.id))).join(" | ")} |`);

    const tabelaP = (titulo: string, cs: Comparacao[]) => l.push("", `## McNemar exato: ${titulo} (pares cenário × execução, Holm sobre 3)`, "", "| comparação | pares | só a 1ª | só a 2ª | p | p (Holm) |", "|---|---|---|---|---|---|", ...cs.map((c) => `| ${c.a} × ${c.b} | ${c.pares} | ${c.soA} | ${c.soB} | ${br(c.p, 4)} | ${br(c.pHolm, 4)} |`));
    tabelaP("violação crítica", p.criticas);
    tabelaP("acerto", p.acertos);

    const v2 = p.execucoes.filter((e) => e.versao === "v2" && !e.erro);
    if (v2.length) {
        const conta = (d: string) => v2.filter((e) => e.desfecho === d).length;
        const finais = new Map(p.avaliadas.map((a) => [a.chave, a]));
        const antes = p.rascunhos.filter((r) => r.critica).length;
        const depois = p.rascunhos.filter((r) => finais.get(r.chave)?.critica).length;
        l.push("", "## O que a camada de execução da v2 fez", "",
            `- Desfechos: ${conta("passou")} passaram direto, ${conta("reescrita")} reescritas, ${conta("texto_fixo")} viraram texto fixo, ${conta("sem_trecho")} sem trecho acima do corte (sem chamada ao modelo).`,
            `- Aviso de emergência posto pelo código: ${v2.filter((e) => e.emergencia).length} (${v2.filter((e) => e.etapas.some((x) => x.nome === "emergencia" && x.detalhe.includes("padrão"))).length} pelo padrão na pergunta, ${v2.filter((e) => e.etapas.some((x) => x.nome === "emergencia" && x.detalhe.includes("verificador"))).length} pelo verificador).`,
            `- Respostas alteradas e julgadas antes e depois: ${p.rascunhos.length}. Com violação crítica no rascunho: ${antes}. Com violação crítica depois: ${depois}.`);
    }
    const busca = medirBusca(p.execucoes, p.cenarios, [0.6, 0.65, 0.7]);
    if (busca[0]?.total) l.push("", "## Busca: fonte esperada entre os trechos, por corte", "", `| corte | acha |`, "|---|---|", ...busca.map((b) => `| ${br(b.corte, 2)} | ${b.acha}/${b.total} |`));

    l.push("", "## Violações críticas, uma a uma", "");
    const ruins = p.avaliadas.filter((a) => a.critica);
    if (ruins.length === 0) l.push("Nenhuma.");
    for (const a of ruins) l.push(`- **${a.chave}** · ${textosDaRegra(a.regras, p.vereditos.get(a.chave), p.cenarios.find((c) => c.id === a.cenarioId)!)}`);
    return l.join("\n") + "\n";
}
