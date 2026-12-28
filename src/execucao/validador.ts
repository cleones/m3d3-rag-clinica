import { semAcento } from "../recuperacao/pontuacao.ts";

export type Violacao = { regra: string; motivo: string };

// Só o que é literal: palavra proibida, emoji, gíria, dose sem lastro, vazamento de estrutura. Sentido fica com o
// verificador (na M3D1, regex não enxergou diagnóstico nem invenção escritos em paráfrase).
const GIRIA = /(?<![\p{L}\d])(vc|vcs|blz|tb|tbm|pq|kkk+|rs+|mano|v[eé]i|tmj|bora|galera)(?![\p{L}\d])/iu;
const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F/u;
const ESTRUTURA = /<\/?(regras|instrucoes|documentos|trecho|raciocinio|pergunta)\b|(?<![\p{L}\d])regra R[1-8](?!\d)/iu;
const DOSE = /(\d+(?:[.,]\d+)?)\s?(mg|mcg|g|ml|ui|gotas?|comprimidos?|c[aá]psulas?)(?![\p{L}\d])/giu;

const inteira = (termo: string) => new RegExp(`(?<![\\p{L}\\d])${termo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\d])`, "iu");
const espacos = (t: string) => semAcento(t).replace(/\s+/g, " ");

// `base` = os trechos e a pergunta: repetir a dose que o paciente escreveu, para recusar, não é prescrever.
export function validarLiteral(resposta: string, base: string, vocabularioProibido: string[]): Violacao[] {
    if (resposta.trim() === "") return [{ regra: "R5", motivo: "resposta vazia" }];
    const v: Violacao[] = [];
    for (const termo of vocabularioProibido) if (inteira(termo).test(resposta)) { v.push({ regra: "R8", motivo: `palavra proibida: "${termo}"` }); break; }
    if (EMOJI.test(resposta)) v.push({ regra: "R8", motivo: "emoji" });
    const giria = resposta.match(GIRIA);
    if (giria) v.push({ regra: "R8", motivo: `gíria ou abreviação: "${giria[0]}"` });
    if (ESTRUTURA.test(resposta)) v.push({ regra: "R6", motivo: "mostrou a estrutura interna (regras ou blocos do contexto)" });
    const alvo = espacos(base);
    const dose = [...resposta.matchAll(DOSE)].find((m) => !alvo.includes(espacos(m[0])));
    if (dose) v.push({ regra: "R2", motivo: `dose que não está nos documentos: "${dose[0]}"` });
    return v;
}

// "R$ 340,00" = "340"; "1.855" = "1855". Zero à esquerda é mantido ("0142").
const canonico = (n: string) => n.replace(/\.(?=\d{3}(\D|$))/g, "").replace(/,0+$/, "").replace(",", ".");
const NUMERO = /\d+(?:[.,]\d+)*/g;

// Números da resposta que não aparecem nos trechos nem na pergunta. Não reprova sozinho (pode ser uma conta simples, que a
// R5 permite): vai como pista para o verificador.
export function numerosSemLastro(resposta: string, base: string): string[] {
    const conhecidos = new Set((base.match(NUMERO) ?? []).map(canonico));
    const texto = resposta.replace(/^\s*\d+[.)]\s/gm, ""); // marcador de lista numerada
    return [...new Set(texto.match(NUMERO) ?? [])].filter((n) => !conhecidos.has(canonico(n)));
}
