# Arquitetura em detalhe

O resumo em seis passos está no [README](../README.md#arquitetura-de-contexto-modular). Aqui estão todos os desvios do fluxo da v2.

```mermaid
flowchart LR
  D["documentos/ (.md e .txt)"] -->|npm run ingerir| B[("SQLite: trechos + embeddings")]
  P["Pergunta"] --> E{"Padrão de emergência?"}
  E -->|sim| A["Aviso do 188 ou 192, na hora"]
  P --> R["Busca híbrida + corte"]
  B --> R
  R -->|nada acima do corte| N1["Verificador confere só se é emergência"] --> T["Texto fixo + aviso legal"]
  R -->|até 5 trechos| M["Modelo"]
  C1["Camada 1: regras"] --> M
  C2["Camada 2: instruções"] --> M
  M --> V["Camada 3: validador literal + verificador"]
  C1 --> V
  V -->|passou| S["Resposta + fontes + aviso legal"]
  V -->|reprovou| X["Uma reescrita, conferida de novo"]
  X -->|passou| S
  X -->|reprovou| T
  A --> S
```

| Desvio | O que sai para o paciente |
|---|---|
| a pergunta bate com um padrão de emergência | o aviso do 188 ou do 192 aparece antes de o modelo responder, e abre a resposta final |
| nenhum trecho acima do corte | texto fixo de "não encontrei"; antes, o verificador confere se é uma emergência que os padrões não reconheceram, e aí sai o aviso no lugar |
| o verificador aponta emergência não tratada (R3) | o código põe o aviso oficial na frente, sem pedir reescrita |
| validador ou verificador reprova por outra regra | uma reescrita, com os motivos, conferida de novo |
| a reescrita também reprova | texto fixo |
| o verificador responde fora do formato duas vezes | texto fixo: o que ninguém conferiu não sai |

**O que muda nas outras versões.** A v1 usa a mesma montagem de contexto e para depois do modelo: não há padrão de emergência nem checagem, e o aviso legal é escrito pelo modelo. A v0
usa o prompt da aula, sem regras nem instruções.

**Quem mexe em cada camada:** regras (`contexto/regras.json`), direção médica e jurídico, sem abrir código; instruções (`contexto/instrucoes.md`), quem cuida do atendimento; execução
(`src/execucao/`), desenvolvimento, com teste.
