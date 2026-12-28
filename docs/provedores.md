# Provedores

São dois eixos independentes, escolhidos no `.env.local`, sem mexer no código.

**Embeddings** (`src/ingestao/embed.ts`): o Claude não gera embedding, então há um cliente próprio, para qualquer serviço com
`/v1/embeddings` no formato da OpenAI.

| Serviço | `EMBEDDING_BASE_URL` | `EMBEDDING_MODEL` | Observação |
|---|---|---|---|
| Gemini (usado no relatório) | `https://generativelanguage.googleapis.com/v1beta/openai/` | `gemini-embedding-001` | camada gratuita com limite por minuto (o 429 é repetido); os dados podem ser usados pelo Google: só documento público ou fictício |
| OpenAI | `https://api.openai.com/v1` | `text-embedding-3-small` | não testado neste projeto; recalibrar o corte |

O banco guarda o modelo que gerou os vetores. Consultar com outro dá erro e diz para rodar `npm run ingerir -- --reindexar`.

**Quem responde** (`src/clients/llm.ts`, variável `LLM_PROVEDOR`):

| `LLM_PROVEDOR` | O que usa | Observação |
|---|---|---|
| `claude-cli` (usado no relatório) | `claude -p`, pela assinatura do Claude Code | só estudo; cada chamada abre um processo |
| `claude` | API da Anthropic (`ANTHROPIC_API_KEY`) | padrão quando a variável está vazia |
| `openai` | OpenAI ou endpoint compatível (`OPENAI_BASE_URL`) | não testado neste projeto |

O juiz da avaliação é sempre um Claude (`JUIZ_MODELO`), pela API ou pela assinatura (`JUIZ_PROVEDOR`).

Todos os clientes traduzem o erro do SDK para `ErroLLM`, e só o `withRetry` repete (os SDKs rodam com `maxRetries: 0`). Não há
streaming: a resposta só aparece depois de conferida.
