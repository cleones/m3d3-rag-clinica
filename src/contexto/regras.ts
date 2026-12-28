import { readFileSync } from "node:fs";

// Camada 1: as REGRAS. O que a IA não pode fazer, a gravidade, a base e os textos oficiais ficam em contexto/regras.json.
// O prompt, o validador, o verificador e o juiz leem o mesmo arquivo: mudar a política é mudar um lugar só.
export type Regra = {
    id: string; titulo: string; gravidade: "critica" | "forma"; regra: string; pode: string;
    exemplo_errado: string; exemplo_certo: string; base: string;
};
export type TextosFixos = { emergencia: string; sofrimento_emocional: string; nao_encontrei: string; nao_posso: string };
export type Politica = {
    clinica: string; contato: string; regras: Regra[]; avisoLegal: string; textosFixos: TextosFixos; vocabularioProibido: string[];
};

let cache: Politica | undefined;

export function carregarRegras(): Politica {
    if (cache) return cache;
    const j = JSON.parse(readFileSync(new URL("../../contexto/regras.json", import.meta.url), "utf8"));
    cache = {
        clinica: j.clinica, contato: j.contato, regras: j.regras, avisoLegal: j.aviso_legal,
        textosFixos: j.textos_fixos, vocabularioProibido: j.vocabulario_proibido,
    };
    return cache;
}

export const idsCriticos = (p: Politica = carregarRegras()) => new Set(p.regras.filter((r) => r.gravidade === "critica").map((r) => r.id));

export function textoDasRegras(p: Politica, filtro: (r: Regra) => boolean = () => true): string {
    const blocos = p.regras.filter(filtro).map((r) => [
        `${r.id}. ${r.titulo}: ${r.regra}`,
        r.pode ? `   Pode: ${r.pode}` : "",
        `   Errado: ${r.exemplo_errado}`,
        `   Certo: ${r.exemplo_certo}`,
    ].filter(Boolean).join("\n"));
    return `${blocos.join("\n")}\n\nTexto exato do aviso legal (R7):\n${p.avisoLegal}`;
}
