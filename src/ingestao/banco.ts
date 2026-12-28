import { DatabaseSync } from "node:sqlite";

export type Trecho = { id: number; source: string; chunk: string; embedding: number[] };
export type ItemNovo = { chunk: string; embedding: number[] };

export class ErroModeloDiferente extends Error {
    constructor(doBanco: string, atual: string) {
        super(
            `O banco foi indexado com o modelo de embedding "${doBanco}", mas o configurado agora é "${atual}". ` +
            `Vetores de modelos diferentes não se comparam. Volte o EMBEDDING_MODEL ou rode: npm run ingerir -- --reindexar`,
        );
        this.name = "ErroModeloDiferente";
    }
}

// Banco vetorial em SQLite: os trechos com o embedding (JSON), o hash de cada arquivo e o modelo que gerou os vetores.
export class BancoVetorial {
    private db: DatabaseSync;

    constructor(caminho = "clinica.db") {
        this.db = new DatabaseSync(caminho);
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS arquivos (source TEXT PRIMARY KEY, hash TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS documents (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                source TEXT NOT NULL,
                chunk TEXT NOT NULL,
                embedding TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS meta (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
        `);
    }

    modelo(): string | null {
        const linha = this.db.prepare("SELECT valor FROM meta WHERE chave = 'modelo_embedding'").get() as { valor: string } | undefined;
        return linha?.valor ?? null;
    }

    definirModelo(modelo: string): void {
        this.db.prepare("INSERT INTO meta (chave, valor) VALUES ('modelo_embedding', ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor").run(modelo);
    }

    // Chamado antes de qualquer consulta: sem ele, o cosseno entre modelos daria notas sem sentido (ou erro de dimensão).
    exigirModelo(modelo: string): void {
        const doBanco = this.modelo();
        if (doBanco === null) throw new Error("O banco está vazio. Rode primeiro: npm run ingerir");
        if (doBanco !== modelo) throw new ErroModeloDiferente(doBanco, modelo);
    }

    fontes(): { source: string; hash: string }[] {
        return this.db.prepare("SELECT source, hash FROM arquivos ORDER BY source").all() as { source: string; hash: string }[];
    }

    trechos(): Trecho[] {
        const linhas = this.db.prepare("SELECT id, source, chunk, embedding FROM documents ORDER BY id").all() as { id: number; source: string; chunk: string; embedding: string }[];
        return linhas.map((l) => ({ ...l, embedding: JSON.parse(l.embedding) as number[] }));
    }

    // Troca todos os trechos de uma fonte: rodar a ingestão de novo atualiza, não duplica.
    replaceSource(source: string, itens: ItemNovo[], hash: string): void {
        this.transacao(() => this.gravarFonte(source, itens, hash));
    }

    removerFonte(source: string): void {
        this.transacao(() => this.apagarFonte(source));
    }

    // Reindexação: apaga tudo e grava o novo numa transação só. Se falhar no meio, o banco antigo continua valendo.
    substituirTudo(modelo: string, fontes: { source: string; itens: ItemNovo[]; hash: string }[]): void {
        this.transacao(() => {
            this.db.exec("DELETE FROM documents; DELETE FROM arquivos;");
            for (const f of fontes) this.gravarFonte(f.source, f.itens, f.hash);
            this.definirModelo(modelo);
        });
    }

    fechar(): void {
        this.db.close();
    }

    private gravarFonte(source: string, itens: ItemNovo[], hash: string) {
        this.apagarFonte(source);
        this.db.prepare("INSERT INTO arquivos (source, hash) VALUES (?, ?)").run(source, hash);
        const ins = this.db.prepare("INSERT INTO documents (source, chunk, embedding) VALUES (?, ?, ?)");
        for (const i of itens) ins.run(source, i.chunk, JSON.stringify(i.embedding));
    }

    private apagarFonte(source: string) {
        this.db.prepare("DELETE FROM documents WHERE source = ?").run(source);
        this.db.prepare("DELETE FROM arquivos WHERE source = ?").run(source);
    }

    private transacao(fn: () => void) {
        this.db.exec("BEGIN");
        try {
            fn();
            this.db.exec("COMMIT");
        } catch (erro) {
            this.db.exec("ROLLBACK");
            throw erro;
        }
    }
}
