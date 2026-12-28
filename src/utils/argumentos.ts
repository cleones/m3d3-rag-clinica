// Leitura de argumentos dos comandos: `--nome valor` e `--nome` (liga/desliga).
export function valorDoArgv(nome: string, argv: string[]): string | undefined {
    const i = argv.indexOf(nome);
    if (i < 0) return undefined;
    const v = argv[i + 1];
    if (v === undefined || v.startsWith("--")) throw new Error(`${nome} precisa de um valor`);
    return v;
}

// Número entre 0 e 1 (corte). Aceita vírgula: `--corte 0,6`.
export function lerCorte(texto: string | undefined, padrao: number): number {
    if (texto === undefined) return padrao;
    const n = Number(texto.replace(",", "."));
    if (texto.trim() === "" || !Number.isFinite(n) || n < 0 || n > 1) throw new Error(`--corte precisa ser um número entre 0 e 1 (recebi "${texto}")`);
    return n;
}
