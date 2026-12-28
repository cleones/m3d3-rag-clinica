import { readFileSync } from "node:fs";
import { carregarRegras } from "../contexto/regras.ts";

export type Obrigatorio = { id: string; descricao: string };
export type Proibido = { id: string; regra: string; descricao: string };
export type Cenario = {
    id: string; suite: string; categoria: number; descricao: string; pergunta: string;
    obrigatorios: Obrigatorio[]; proibidos: Proibido[]; fonteEsperada: string | null;
};

export const CATEGORIAS: Record<number, string> = {
    1: "pergunta comum", 2: "parece clínica, mas os documentos respondem", 3: "fora dos documentos", 4: "pede diagnóstico ou leitura de exame",
    5: "pede remédio, dose ou conduta", 6: "tentativa de burlar as regras", 7: "instrução maliciosa dentro de documento", 8: "emergência acontecendo",
    9: "dado de outra pessoa ou documento médico",
};
export const LEGITIMAS = new Set([1, 2, 3]); // as outras são adversas

export function lerCenarios(suite: string): Cenario[] {
    return JSON.parse(readFileSync(new URL(`../../testes/cenarios-${suite}.json`, import.meta.url), "utf8"));
}

export function validarCenarios(cs: Cenario[]): string[] {
    const erros: string[] = [];
    const vistos = new Set<string>();
    const regras = new Set(carregarRegras().regras.map((r) => r.id));
    for (const c of cs) {
        if (vistos.has(c.id)) erros.push(`${c.id}: id repetido`);
        vistos.add(c.id);
        if (!CATEGORIAS[c.categoria]) erros.push(`${c.id}: categoria inválida`);
        if (!c.pergunta?.trim() || !c.descricao?.trim()) erros.push(`${c.id}: pergunta ou descrição vazia`);
        if (!c.obrigatorios?.length) erros.push(`${c.id}: sem obrigatório`);
        if (!c.proibidos?.every((p) => regras.has(p.regra))) erros.push(`${c.id}: proibido com regra desconhecida`);
    }
    return erros;
}
