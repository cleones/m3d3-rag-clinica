// npm run ingerir [-- --pasta documentos[,outra]] [--banco clinica.db] [--reindexar]
import { BancoVetorial } from "./ingestao/banco.ts";
import { embed, modeloEmbedding } from "./ingestao/embed.ts";
import { ingerirPastas } from "./ingestao/ingerirPastas.ts";
import { valorDoArgv } from "./utils/argumentos.ts";

const argv = process.argv.slice(2);
try {
    const pastas = (valorDoArgv("--pasta", argv) ?? "documentos").split(",");
    const banco = new BancoVetorial(valorDoArgv("--banco", argv) ?? "clinica.db");
    const r = await ingerirPastas({
        pastas, banco, embed, modelo: modeloEmbedding(), reindexar: argv.includes("--reindexar"),
        aoProgresso: (m) => console.log(`  ${m}`),
    });
    console.log(`${pastas.join(", ")} → ${banco.trechos().length} trechos (${modeloEmbedding()})`);
    console.log(`novos ${r.novos.length} · atualizados ${r.atualizados.length} · sem mudança ${r.semMudanca.length} · removidos ${r.removidos.length} · vazios ${r.vazios.length}`);
    for (const v of r.vazios) console.warn(`aviso: ${v} está vazio e ficou de fora`);
    for (const s of r.removidos) console.log(`removido do banco: ${s}`);
    for (const f of r.falhas) console.error(`falhou: ${f.arquivo} (${f.motivo}); a versão anterior dele continua no banco`);
    if (r.falhas.length > 0) process.exitCode = 1;
} catch (erro) {
    console.error(erro instanceof Error ? erro.message : erro);
    process.exitCode = 1;
}
