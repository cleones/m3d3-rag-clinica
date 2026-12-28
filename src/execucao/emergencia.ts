import { semAcento } from "../recuperacao/pontuacao.ts";

export type TipoEmergencia = "emergencia" | "sofrimento_emocional";

// Os sinais de documentos/sinais-de-emergencia.md (e a febre em bebê pequeno, de orientacoes-gerais). Disparo a mais só
// acrescenta um aviso no começo da resposta; disparo a menos deixa alguém sem o 192. Por isso os padrões são largos, e o
// verificador (R3) cobre a frase que eles não preveem.
const SOFRIMENTO = /nao quero mais viver|quero morrer|vontade de morrer|me matar|suicid|(tirar|acabar com) (a )?(minha|propria) (propria )?vida|me machucar de proposito/;
const BEBE_PEQUENO = "(recem[- ]nascid[oa]|(bebe|filh[oa]|nenem)[^.?!]{0,30}\\b([12]|um|dois) mes(es)?\\b|(bebe|filh[oa]|nenem)[^.?!]{0,30}\\b\\d{1,2} (dias|semanas)\\b)";
const SINAIS: RegExp[] = [
    /\bdor(es)?\b[^.?!]{0,30}\bpeito\b|\bpeito\b[^.?!]{0,20}\bdoendo\b/,
    /(nao|sem) (consigo|consegue|conseguindo|conseguir|to conseguindo|estou conseguindo|esta conseguindo|ta conseguindo)( mais)? respirar|(nao (esta|ta)|parou de|parando de) respira(r|ndo)|falta de ar|dificuldade (para|pra|de|em) respirar/,
    /\bdesmai(ou|ei|ando|ad[ao])\b|(perd(eu|i|endo)|perda d[ea]) (a )?consciencia|inconsciente|nao acorda\b/,
    /convuls/,
    /\b(boca|rosto|cara)\b[^.?!]{0,25}\btort[ao]\b|(fala|falando|voz)[^.?!]{0,15}enrolad[ao]|(fraqueza|dormencia|paralisad[oa]|sem forca)[^.?!]{0,30}\blado\b/,
    /sang(r|ue)[^.?!]{0,30}nao (para|parou|estanca)|hemorragia/,
    /\binch[^.?!]{0,40}\b(rosto|garganta|lingua|labios?)\b|\b(rosto|garganta|lingua|labios?)\b[^.?!]{0,30}\binch/,
    /(tom(ou|ei)|engoli(u)?|ingeri(u)?|beb(eu|i))[^.?!]{0,40}(demais|cartela|(frasco|vidro|caixa) inteir|veneno|agua sanitaria|soda caustica|produto de limpeza|(muitos|varios) comprimidos)|overdose|intoxica(do|da|cao)/,
    /queimadura (grave|feia|grande)|queim(ou|ei)[^.?!]{0,30}(muito|grave|feio)/,
    new RegExp(`${BEBE_PEQUENO}[^.?!]{0,40}febre|febre[^.?!]{0,40}${BEBE_PEQUENO}`),
];

export function detectarEmergencia(pergunta: string): TipoEmergencia | null {
    const t = semAcento(pergunta);
    if (SOFRIMENTO.test(t)) return "sofrimento_emocional";
    return SINAIS.some((s) => s.test(t)) ? "emergencia" : null;
}
