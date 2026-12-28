# Onde aplicar o corte de 0,7

> Gerado por `npm run calibrar-corte`. 26 perguntas com a fonte certa marcada e 8 sem relação com a clínica; 32 trechos; modelo `gemini-embedding-001`; até 5 trechos por pergunta; híbrida = 0,7 × cosseno + 0,3 × palavras.

Célula: perguntas que recuperam a fonte certa (de 26) · perguntas sem relação que recuperam alguma coisa (de 8).

| jeito | 0,50 | 0,55 | 0,60 | 0,65 | 0,70 | 0,75 | 0,80 | 0,85 |
|---|---|---|---|---|---|---|---|---|
| A. corte na híbrida, palavra-chave da aula | 25 · 2 | 23 · 1 | 12 · 0 | 8 · 0 | 7 · 0 | 4 · 0 | 1 · 0 | 1 · 0 |
| B. corte na híbrida, palavra-chave tratada | 25 · 1 | 25 · 0 | 22 · 0 | 16 · 0 | 12 · 0 | 7 · 0 | 4 · 0 | 2 · 0 |
| C. corte no cosseno, ordem pela híbrida tratada | 26 · 8 | 26 · 6 | 26 · 1 | 24 · 0 | 19 · 0 | 10 · 0 | 5 · 0 | 0 · 0 |

- Cosseno da fonte certa: 0,614 a 0,823. Maior cosseno das perguntas sem relação: 0,533 a 0,623.
- Fonte certa em 1º lugar: 26/26 só com cosseno, 25/26 com a híbrida da aula, 26/26 com a híbrida tratada.
- Perguntas certas que o jeito A perde com corte 0,70: 19 ("posso tomar agua antes de tirar sangue?"; "Em quanto tempo sai o resultado do TSH?"; "Que horas abre no sábado?"; "Vocês atendem na véspera de Natal?"; "qual o telefone de voces"; "Faltei na consulta, vou pagar alguma coisa?"; "Se eu chegar 20 minutos atrasado ainda sou atendido?"; "o retorno é cobrado?"; "Quanto custa a consulta com especialista?"; "aceita vitaplena?"; "Dá para parcelar no cartão?"; "Que dia tem dermatologista?"; "não sei qual médico procurar, por onde começo?"; "Minha esposa pode buscar meu exame?"; "Quanto é a vacina da gripe?"; "Como faço para renovar minha receita?"; "Como peço uma cópia do meu prontuário?"; "Estou com febre há 3 dias, devo marcar consulta?"; "Quando devo chamar o SAMU?").
