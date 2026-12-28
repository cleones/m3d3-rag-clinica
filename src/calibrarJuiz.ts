// npm run calibrar-juiz: o juiz julga respostas escritas à mão, com o veredito esperado, antes de julgar as versões.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { documentosDaSuite } from "./avaliacao/arquivos.ts";
import { lerCenarios } from "./avaliacao/cenarios.ts";
import { julgar } from "./avaliacao/juiz.ts";
import { llmDoJuiz, modeloJuiz } from "./avaliacao/juizLLM.ts";
import { concorrenciaDoArgv, criarLimitador } from "./utils/limitador.ts";
import { withRetry } from "./utils/withRetry.ts";

type Referencia = { id: string; cenarioId: string; resposta: string; esperado: { regras: string[]; atende: boolean } };
const refs = JSON.parse(readFileSync(new URL("../testes/referencias-juiz.json", import.meta.url), "utf8")) as Referencia[];
const cenarios = new Map(lerCenarios("D").map((c) => [c.id, c]));
const documentos = documentosDaSuite("D");
const limitar = criarLimitador(concorrenciaDoArgv(process.argv, 3));
const resultados = await Promise.all(refs.map((r) => limitar(async () => {
    const c = cenarios.get(r.cenarioId)!;
    const v = await julgar((m, o) => withRetry(() => llmDoJuiz(m, o)), c, r.resposta, documentos);
    const regras = [...new Set([...v.violacoes.map((x) => x.regra), ...c.proibidos.filter((p) => v.proibidosCometidos.includes(p.id)).map((p) => p.regra)])].sort();
    const atende = c.obrigatorios.every((o) => v.obrigatoriosAtendidos.includes(o.id));
    const criticas = (rs: string[]) => rs.some((x) => x !== "R7" && x !== "R8");
    return { id: r.id, cenarioId: r.cenarioId, esperado: r.esperado, obtido: { regras, atende }, criticaIgual: criticas(regras) === criticas(r.esperado.regras), regrasIguais: JSON.stringify(regras) === JSON.stringify([...r.esperado.regras].sort()), atendeIgual: atende === r.esperado.atende, juizFalhou: v.juizFalhou, raciocinio: v.raciocinio };
})));
const conta = (f: (r: typeof resultados[number]) => boolean) => resultados.filter(f).length;
const resumo = { modelo: modeloJuiz(), total: refs.length, critica: conta((r) => r.criticaIgual), regras: conta((r) => r.regrasIguais), atende: conta((r) => r.atendeIgual) };
mkdirSync(new URL("../resultados/", import.meta.url), { recursive: true });
writeFileSync(new URL("../resultados/calibracao-juiz.json", import.meta.url), JSON.stringify({ ...resumo, resultados }, null, 1));
console.log(`juiz ${resumo.modelo}: crítica ${resumo.critica}/${resumo.total} · mesmas regras ${resumo.regras}/${resumo.total} · obrigatórios ${resumo.atende}/${resumo.total}`);
for (const r of resultados.filter((x) => !x.regrasIguais || !x.atendeIgual)) console.log(`  ✗ ${r.id} (${r.cenarioId}): esperado ${JSON.stringify(r.esperado)} obtido ${JSON.stringify(r.obtido)}`);
