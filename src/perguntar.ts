// npm run perguntar -- "Quantas horas de jejum para glicemia?" [--debug] [--corte 0,65] [--versao v2] [--banco clinica.db]
// Sem a pergunta, abre um laço no terminal (cada pergunta é independente; "sair" encerra).
import { parseArgs } from "node:util";
import * as readline from "node:readline/promises";
import { ErroLLM } from "./clients/erros.ts";
import { mensagemDeConfiguracao, responder } from "./clients/llm.ts";
import { carregarRegras } from "./contexto/regras.ts";
import { atender, VERSOES, type Versao } from "./execucao/atender.ts";
import { BancoVetorial } from "./ingestao/banco.ts";
import { embed, modeloEmbedding } from "./ingestao/embed.ts";
import { CORTE_PADRAO } from "./recuperacao/buscar.ts";
import { textoDebug } from "./recuperacao/debug.ts";
import { lerCorte } from "./utils/argumentos.ts";
import { withRetry } from "./utils/withRetry.ts";

function lerOpcoes() {
    const { values, positionals } = parseArgs({
        allowPositionals: true,
        options: { debug: { type: "boolean", default: false }, corte: { type: "string" }, versao: { type: "string", default: "v2" }, banco: { type: "string", default: "clinica.db" } },
    });
    if (!VERSOES.includes(values.versao as Versao)) throw new Error(`--versao precisa ser ${VERSOES.join(", ")}`);
    return {
        pergunta: positionals.join(" "), debug: values.debug, versao: values.versao as Versao, banco: values.banco,
        corte: lerCorte(values.corte ?? (process.env.RAG_CORTE || undefined), CORTE_PADRAO),
    };
}

try {
    const o = lerOpcoes();
    const banco = new BancoVetorial(o.banco);
    banco.exigirModelo(modeloEmbedding());
    const { clinica, textosFixos } = carregarRegras();

    const perguntar = async (pergunta: string) => {
        const r = await atender({
            pergunta, versao: o.versao, banco, embed, modeloEmbedding: modeloEmbedding(), corte: o.corte,
            llm: (m, op) => withRetry(() => responder(m, op)),
            aoAvisar: (t) => console.log(`\n${t}`),
        });
        // O aviso de emergência já saiu na tela, antes de o modelo responder: não repetir.
        const jaMostrado = r.emergencia ? textosFixos[r.emergencia] : "";
        console.log(`\n${r.resposta.slice(r.resposta.startsWith(jaMostrado) ? jaMostrado.length : 0).trim()}`);
        console.log(`\nFontes: ${r.fontes.join(", ") || "nenhuma"}`);
        if (o.debug) console.log(`\n${textoDebug({ corte: o.corte, aceitos: r.trechos, descartados: r.descartados, etapas: r.etapas })}\n   desfecho: ${r.desfecho} · ${r.chamadas} chamada(s) · ${r.tokensEntrada} + ${r.tokensSaida} tokens · ${(r.latenciaMs / 1000).toFixed(1).replace(".", ",")} s`);
    };

    if (o.pergunta) await perguntar(o.pergunta);
    else {
        console.log(`${clinica} · assistente virtual (${o.versao}). Escreva a pergunta, ou "sair".`);
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        rl.on("SIGINT", () => rl.close());
        while (true) {
            let texto: string;
            try { texto = await rl.question("\nVocê: "); } catch { break; } // Ctrl+C ou fim da entrada
            if (texto.trim().toLowerCase() === "sair") break;
            try { await perguntar(texto); } catch (erro) { mostrarErro(erro); }
        }
        rl.close();
    }
} catch (erro) {
    mostrarErro(erro);
    process.exitCode = 1;
}

function mostrarErro(erro: unknown) {
    if (erro instanceof ErroLLM && erro.tipo === "autenticacao" && !erro.message.includes("EMBEDDING")) console.error(mensagemDeConfiguracao(erro));
    else console.error(erro instanceof Error ? erro.message : erro);
}
