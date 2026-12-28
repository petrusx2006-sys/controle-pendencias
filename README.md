# Controle-pendencias

Eu preciso de um aplicativo muito simples, com design limpo e direto, para uso interno da minha organização.

O que o aplicativo precisa conter:
1. Cadastro de produtos: cadastrar automaticamente os produtos da tabela de valores anexada (Tabela_de_Valores_Outubro_Atualizada (2).pdf) com seus respectivos preços unitários, e também permitir cadastrar novos produtos manualmente.
2. Organização em abas por rodada de compra coletiva (ex: "1ª Compra Coletiva", "2ª Compra Coletiva") com botão para criar novas abas facilmente.
3. Na aba da 1ª Compra Coletiva, cadastrar todos os participantes e seus respectivos pedidos a partir do arquivo anexado (1° Compra PEDIDO POR PARTICIPANTE.pdf).
4. Para cada participante e seus pedidos:
   - Nome do cliente.
   - Lista dos produtos adquiridos com quantidade e tipo: (L) = Lote fechado ou (M) = Mix.
   - Taxa do Mix: produtos marcados com (L) não pagam taxa. Produtos marcados com (M) pagam taxa do mix de R$ 35,00 por produto (calcular e exibir esse valor do mix automaticamente).
   - Campos manuais para preenchimento futuro de "Imposto" e "Frete", além de outras taxas se houver.
   - Soma dos produtos + taxas = valor total do pedido. Para clientes com valores adicionais indicados no PDF por desistências posteriores, somar esses valores.
   - Produtos com variações de dosagem não constantes na tabela principal devem ficar com o valor em branco para preenchimento posterior.
   - Controle de entrega: checkbox de status de entrega individual por item (permitindo entrega parcial antecipada) e botão para marcar todos os itens do cliente como entregues de uma vez só.
5. Permitir cadastrar novos pedidos e novos clientes manualmente em qualquer compra coletiva.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/7f2a43b0-c25e-4e93-bd4b-9c8ac19a5431).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
