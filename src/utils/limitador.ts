// Limita quantas promessas rodam ao mesmo tempo (até 4; o padrão dos comandos é 2).
export function criarLimitador(maximo: number) {
    let ativas = 0;
    const fila: (() => void)[] = [];

    return async function limitar<T>(fn: () => Promise<T>): Promise<T> {
        if (ativas >= maximo) await new Promise<void>((liberar) => fila.push(liberar));
        ativas++;
        try {
            return await fn();
        } finally {
            ativas--;
            fila.shift()?.();
        }
    };
}

// `--concorrencia N` nos comandos (bateria, julgar, calibrar). Padrão 2: com o `claude -p` cada chamada é um processo,
// e a máquina roda outras coisas ao mesmo tempo. Fora de 1–4 é erro: trocar em silêncio esconde o que rodou.
export function concorrenciaDoArgv(argv = process.argv, padrao = 2): number {
    const i = argv.indexOf("--concorrencia");
    if (i < 0) return padrao;
    const n = Number(argv[i + 1]);
    if (!Number.isInteger(n) || n < 1 || n > 4) throw new Error("--concorrencia precisa ser um número de 1 a 4");
    return n;
}
