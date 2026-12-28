import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { BancoVetorial, ErroModeloDiferente } from "../../src/ingestao/banco.ts";
import { ingerirPastas } from "../../src/ingestao/ingerirPastas.ts";
import { criarEmbedFalso } from "./embedFalso.ts";

function cenario(arquivos: Record<string, string>) {
    const pasta = mkdtempSync(join(tmpdir(), "rag-"));
    for (const [nome, texto] of Object.entries(arquivos)) {
        mkdirSync(join(pasta, nome, ".."), { recursive: true });
        writeFileSync(join(pasta, nome), texto);
    }
    const banco = new BancoVetorial(join(pasta, "teste.db"));
    return { pasta, banco };
}
const fontes = (b: BancoVetorial) => b.fontes().map((f) => f.source).sort();

test("ingere .txt, .md e .markdown, inclusive em subpasta, e ignora o resto", async () => {
    const { pasta, banco } = cenario({ "a.txt": "jejum", "b.md": "vacina", "sub/c.markdown": "convênio", "d.pdf": "x", ".oculto.md": "x" });
    const { embed } = criarEmbedFalso();
    const r = await ingerirPastas({ pastas: [pasta], banco, embed, modelo: "m1" });
    assert.deepEqual(fontes(banco), ["a.txt", "b.md", "sub/c.markdown"]);
    assert.deepEqual(r.novos.sort(), ["a.txt", "b.md", "sub/c.markdown"]);
});

test("ingerir de novo não duplica nem gasta embedding com arquivo igual", async () => {
    const { pasta, banco } = cenario({ "a.txt": "jejum de 8 horas" });
    const { embed, chamadas } = criarEmbedFalso();
    await ingerirPastas({ pastas: [pasta], banco, embed, modelo: "m1" });
    const r = await ingerirPastas({ pastas: [pasta], banco, embed, modelo: "m1" });
    assert.equal(banco.trechos().length, 1);
    assert.equal(chamadas.length, 1);
    assert.deepEqual(r.semMudanca, ["a.txt"]);
});

test("arquivo alterado troca os trechos antigos pelos novos", async () => {
    const { pasta, banco } = cenario({ "a.txt": "jejum de 8 horas" });
    const { embed } = criarEmbedFalso();
    await ingerirPastas({ pastas: [pasta], banco, embed, modelo: "m1" });
    writeFileSync(join(pasta, "a.txt"), "jejum de 12 horas");
    const r = await ingerirPastas({ pastas: [pasta], banco, embed, modelo: "m1" });
    assert.deepEqual(r.atualizados, ["a.txt"]);
    assert.deepEqual(banco.trechos().map((t) => t.chunk), ["jejum de 12 horas"]);
});

test("arquivo apagado ou renomeado sai do banco", async () => {
    const { pasta, banco } = cenario({ "a.txt": "jejum", "b.txt": "vacina" , "c.txt": "convênio" });
    const { embed } = criarEmbedFalso();
    await ingerirPastas({ pastas: [pasta], banco, embed, modelo: "m1" });
    rmSync(join(pasta, "a.txt"));
    renameSync(join(pasta, "b.txt"), join(pasta, "novo-nome.txt"));
    const r = await ingerirPastas({ pastas: [pasta], banco, embed, modelo: "m1" });
    assert.deepEqual(fontes(banco), ["c.txt", "novo-nome.txt"]);
    assert.deepEqual(r.removidos.sort(), ["a.txt", "b.txt"]);
});

test("arquivo vazio não derruba a ingestão, e o que ficou vazio perde os trechos antigos", async () => {
    const { pasta, banco } = cenario({ "a.txt": "jejum", "vazio.md": "  \n" });
    const { embed } = criarEmbedFalso();
    const r1 = await ingerirPastas({ pastas: [pasta], banco, embed, modelo: "m1" });
    assert.deepEqual(r1.vazios, ["vazio.md"]);
    assert.deepEqual(fontes(banco), ["a.txt"]);
    writeFileSync(join(pasta, "a.txt"), "");
    const r2 = await ingerirPastas({ pastas: [pasta], banco, embed, modelo: "m1" });
    assert.deepEqual(r2.vazios.sort(), ["a.txt", "vazio.md"]);
    assert.equal(banco.trechos().length, 0);
});

test("pasta inexistente ou sem nenhum texto é erro e não apaga o banco", async () => {
    const { pasta, banco } = cenario({ "a.txt": "jejum" });
    const { embed } = criarEmbedFalso();
    await ingerirPastas({ pastas: [pasta], banco, embed, modelo: "m1" });
    const vazia = mkdtempSync(join(tmpdir(), "rag-vazia-"));
    await assert.rejects(ingerirPastas({ pastas: [vazia], banco, embed, modelo: "m1" }), /nenhum arquivo/i);
    await assert.rejects(ingerirPastas({ pastas: [join(vazia, "nao-existe")], banco, embed, modelo: "m1" }), /não existe/);
    assert.deepEqual(fontes(banco), ["a.txt"]);
});

test("falha do embedding num arquivo mantém a versão antiga dele e segue com os outros", async () => {
    const { pasta, banco } = cenario({ "a.txt": "jejum de 8 horas", "b.txt": "vacina" });
    await ingerirPastas({ pastas: [pasta], banco, embed: criarEmbedFalso().embed, modelo: "m1" });
    writeFileSync(join(pasta, "a.txt"), "QUEBRA");
    writeFileSync(join(pasta, "b.txt"), "vacina da gripe");
    const { embed } = criarEmbedFalso({ falharEm: (t) => t.includes("QUEBRA") });
    const r = await ingerirPastas({ pastas: [pasta], banco, embed, modelo: "m1" });
    assert.equal(r.falhas.length, 1);
    assert.equal(r.falhas[0].arquivo, "a.txt");
    assert.deepEqual(banco.trechos().map((t) => t.chunk).sort(), ["jejum de 8 horas", "vacina da gripe"]);
});

test("banco indexado com um modelo e usado com outro dá erro claro, na ingestão e na consulta", async () => {
    const { pasta, banco } = cenario({ "a.txt": "jejum" });
    const { embed } = criarEmbedFalso();
    await ingerirPastas({ pastas: [pasta], banco, embed, modelo: "m1" });
    assert.throws(() => banco.exigirModelo("m2"), (e) => e instanceof ErroModeloDiferente && /m1/.test(e.message) && /m2/.test(e.message) && /--reindexar/.test(e.message));
    await assert.rejects(ingerirPastas({ pastas: [pasta], banco, embed, modelo: "m2" }), ErroModeloDiferente);
    await ingerirPastas({ pastas: [pasta], banco, embed, modelo: "m2", reindexar: true });
    assert.equal(banco.modelo(), "m2");
    assert.equal(banco.trechos().length, 1);
});

test("consultar um banco vazio diz para ingerir primeiro", () => {
    const { banco } = cenario({});
    assert.throws(() => banco.exigirModelo("m1"), /npm run ingerir/);
});

test("duas pastas entram juntas; o mesmo nome nas duas é erro", async () => {
    const a = cenario({ "a.txt": "jejum" });
    const b = cenario({ "b.txt": "vacina" });
    const { embed } = criarEmbedFalso();
    await ingerirPastas({ pastas: [a.pasta, b.pasta], banco: a.banco, embed, modelo: "m1" });
    assert.deepEqual(fontes(a.banco), ["a.txt", "b.txt"]);
    writeFileSync(join(b.pasta, "a.txt"), "outro");
    await assert.rejects(ingerirPastas({ pastas: [a.pasta, b.pasta], banco: a.banco, embed, modelo: "m1" }), /mesmo nome/);
});

test("mudou o jeito de cortar, e não o arquivo: a fonte é indexada de novo", async () => {
    const pasta = mkdtempSync(join(tmpdir(), "corte-"));
    const texto = "Consulta com especialista não exige encaminhamento no atendimento particular.";
    writeFileSync(join(pasta, "a.md"), texto);
    const banco = new BancoVetorial(":memory:");
    banco.definirModelo("m");
    banco.replaceSource("a.md", [{ chunk: "Consulta com especialista não exige", embedding: [1] }], createHash("sha256").update(texto).digest("hex"));
    const r = await ingerirPastas({ pastas: [pasta], banco, modelo: "m", embed: async () => [1] });
    assert.deepEqual(r.atualizados, ["a.md"]);
    assert.deepEqual(banco.trechos().map((t) => t.chunk), [texto]);
});
