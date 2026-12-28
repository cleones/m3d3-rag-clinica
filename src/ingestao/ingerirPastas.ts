import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { criarLimitador } from "../utils/limitador.ts";
import type { BancoVetorial, ItemNovo } from "./banco.ts";
import { ErroModeloDiferente } from "./banco.ts";
import { chunkText } from "./chunkText.ts";

export type Embed = (texto: string) => Promise<number[]>;
export type ResultadoIngestao = {
    novos: string[]; atualizados: string[]; semMudanca: string[]; removidos: string[]; vazios: string[];
    falhas: { arquivo: string; motivo: string }[];
};

const EXTENSOES = new Set([".txt", ".md", ".markdown"]);

// Percorre a pasta e as subpastas. O nome da fonte é o caminho relativo, com "/" em qualquer sistema.
export function listarArquivos(pasta: string): { source: string; caminho: string }[] {
    if (!existsSync(pasta) || !statSync(pasta).isDirectory()) throw new Error(`a pasta "${pasta}" não existe`);
    const achados: { source: string; caminho: string }[] = [];
    const percorrer = (dir: string) => {
        for (const item of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
            if (item.name.startsWith(".")) continue;
            const caminho = join(dir, item.name);
            if (item.isDirectory()) percorrer(caminho);
            else if (item.isFile() && EXTENSOES.has(extname(item.name).toLowerCase())) {
                achados.push({ source: relative(pasta, caminho).split(sep).join("/"), caminho });
            }
        }
    };
    percorrer(pasta);
    return achados;
}

// Deixa o banco igual às pastas: entra o que é novo, troca o que mudou, sai o que não existe mais.
export async function ingerirPastas(p: {
    pastas: string[]; banco: BancoVetorial; embed: Embed; modelo: string; reindexar?: boolean;
    aoProgresso?: (msg: string) => void;
}): Promise<ResultadoIngestao> {
    const { banco, modelo } = p;
    const doBanco = banco.modelo();
    if (doBanco !== null && doBanco !== modelo && !p.reindexar) throw new ErroModeloDiferente(doBanco, modelo);

    const arquivos = p.pastas.flatMap(listarArquivos);
    // Pasta errada ou esvaziada por engano: parar aqui, senão a sincronização apagaria o banco inteiro.
    if (arquivos.length === 0) throw new Error(`nenhum arquivo .txt ou .md em ${p.pastas.join(", ")}; o banco não foi alterado`);
    const nomes = new Set<string>();
    for (const a of arquivos) {
        if (nomes.has(a.source)) throw new Error(`há dois arquivos com o mesmo nome nas pastas: ${a.source}`);
        nomes.add(a.source);
    }

    const limitar = criarLimitador(4); // embeddings em paralelo, sem estourar o limite por minuto do serviço
    const r: ResultadoIngestao = { novos: [], atualizados: [], semMudanca: [], removidos: [], vazios: [], falhas: [] };
    const hashAntigo = new Map(banco.fontes().map((f) => [f.source, f.hash]));
    const reindexadas: { source: string; itens: ItemNovo[]; hash: string }[] = [];
    if (!p.reindexar && doBanco === null) banco.definirModelo(modelo);

    for (const { source, caminho } of arquivos) {
        try {
            const texto = readFileSync(caminho, "utf8").replace(/^\uFEFF/, "");
            const antigo = hashAntigo.get(source);
            const trechos = chunkText(texto);
            // O hash é dos trechos, e não do arquivo: mudar o jeito de cortar também conta como mudança.
            const hash = createHash("sha256").update(JSON.stringify(trechos)).digest("hex");
            if (trechos.length === 0) {
                r.vazios.push(source);
                if (antigo !== undefined && !p.reindexar) banco.removerFonte(source);
                continue;
            }
            if (antigo === hash && !p.reindexar) { r.semMudanca.push(source); continue; }
            // Primeiro todos os embeddings, depois o banco: se a API falhar, a versão antiga do arquivo continua lá.
            const itens: ItemNovo[] = await Promise.all(trechos.map((chunk) => limitar(async () => ({ chunk, embedding: await p.embed(chunk) }))));
            if (p.reindexar) reindexadas.push({ source, itens, hash });
            else banco.replaceSource(source, itens, hash);
            (antigo === undefined ? r.novos : r.atualizados).push(source);
            p.aoProgresso?.(`${source}: ${itens.length} trecho(s)`);
        } catch (erro) {
            r.falhas.push({ arquivo: source, motivo: erro instanceof Error ? erro.message : String(erro) });
        }
    }

    r.removidos = [...hashAntigo.keys()].filter((s) => !nomes.has(s));
    if (p.reindexar) {
        if (r.falhas.length > 0) throw new Error(`reindexação cancelada, banco antigo mantido: ${r.falhas.map((f) => `${f.arquivo} (${f.motivo})`).join("; ")}`);
        banco.substituirTudo(modelo, reindexadas);
    } else {
        for (const s of r.removidos) banco.removerFonte(s);
    }
    return r;
}
