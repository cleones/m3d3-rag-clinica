import Openai from "openai";
import { ErroLLM, traduzirErroDoSdk } from "../clients/erros.ts";
import { withRetry } from "../utils/withRetry.ts";

// O embedding independe do LLM_PROVEDOR: o Claude não gera embedding. Serve qualquer serviço com /v1/embeddings no
// formato da OpenAI (OpenAI, Gemini, Ollama). Variáveis vazias caem nas do chat (OPENAI_*): por isso `||`, e não `??`.
export const modeloEmbedding = () => process.env.EMBEDDING_MODEL || "text-embedding-3-small";

let cliente: Openai | undefined;

function obterCliente(): Openai {
    const apiKey = process.env.EMBEDDING_API_KEY || process.env.OPENAI_API_KEY;
    if (!apiKey) throw new ErroLLM({ tipo: "autenticacao", provedor: "openai", mensagem: "EMBEDDING_API_KEY ausente: configure no .env.local (ver docs/provedores.md)" });
    cliente ??= new Openai({
        apiKey,
        baseURL: process.env.EMBEDDING_BASE_URL || process.env.OPENAI_BASE_URL || undefined,
        maxRetries: 0, // quem repete é o withRetry
    });
    return cliente;
}

export async function embed(texto: string): Promise<number[]> {
    return withRetry(async () => {
        try {
            const r = await obterCliente().embeddings.create({ model: modeloEmbedding(), input: texto });
            return r.data[0].embedding;
        } catch (erro) {
            throw traduzirErroDoSdk(erro, "openai", Openai);
        }
    }, 5, 4); // até ~1 min de espera: o limite gratuito do Gemini é por minuto
}
