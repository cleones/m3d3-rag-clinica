import assert from "node:assert/strict";
import { test } from "node:test";
import { lerCorte, valorDoArgv } from "../../src/utils/argumentos.ts";

test("lê o valor, devolve undefined quando falta e recusa argumento sem valor", () => {
    assert.equal(valorDoArgv("--pasta", ["--pasta", "docs"]), "docs");
    assert.equal(valorDoArgv("--pasta", []), undefined);
    assert.throws(() => valorDoArgv("--pasta", ["--pasta", "--debug"]), /precisa de um valor/);
});

test("corte: padrão, vírgula ou ponto, e recusa fora de 0 a 1", () => {
    assert.equal(lerCorte(undefined, 0.7), 0.7);
    assert.equal(lerCorte("0,6", 0.7), 0.6);
    assert.equal(lerCorte("0", 0.7), 0);
    for (const ruim of ["2", "-1", "abc", ""]) assert.throws(() => lerCorte(ruim, 0.7), /entre 0 e 1/);
});
