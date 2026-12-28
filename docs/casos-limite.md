# Casos-limite da ingestão e da consulta

| Situação | O que o sistema faz |
|---|---|
| arquivo ingerido de novo, sem mudança | pula (compara o hash); não duplica |
| arquivo alterado, renomeado ou apagado | troca os trechos numa transação; o que saiu da pasta sai do banco |
| arquivo vazio | avisa e segue com os outros |
| pasta sem nenhum texto | erro; o banco não é alterado |
| outra pasta no mesmo banco | os documentos da pasta anterior saem do banco; para manter os dois, use `--banco` |
| banco indexado com um modelo de embedding e consultado com outro | erro que diz os dois modelos e o comando para reindexar |
| banco inexistente | erro que manda rodar `npm run ingerir` |
| pergunta vazia ou com mais de 2.000 caracteres | erro, sem chamar o modelo |
| nenhum trecho acima do corte | texto fixo; na v2, o verificador ainda confere se é uma emergência |
| verificador responde fora do formato duas vezes | a resposta não sai; vai o texto fixo |
