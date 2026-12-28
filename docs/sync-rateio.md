# Sincronização de compras coletivas

Endpoint: `https://controlerateios.lovable.app/api/public/sync-rateio`

Ambos os métodos exigem `Authorization: Bearer <valor de SYNC_SECRET>`.
O mesmo segredo deve ser configurado nos dois aplicativos, nunca em código ou na URL.
Não há autenticação por senha do organizador nesta integração. Sem o segredo, a rota fica bloqueada (503).

## GET

Resposta: `{ "rounds": [{ "id": "id-da-rodada", "name": "Nome da compra" }] }`.
Não retorna dados pessoais, pedidos, valores ou contatos.

## POST

Enviar `Content-Type: application/json`, com até 2 MB:

```json
{
  "round_id": "id-da-rodada",
  "products": [{
    "id": "id-opcional-do-produto",
    "name": "Nome do produto",
    "price": 260
  }],
  "clients": [{
    "id": "id-estavel-do-cliente",
    "name": "Nome do cliente",
    "telefone": "11999999999",
    "items": [{ "id": "id-opcional-do-item", "productId": "id-do-produto", "productName": "Nome do produto", "qty": 2, "type": "L" }]
  }],
  "contacts": [{
    "client_id": "id-estavel-do-cliente",
    "client_name": "Nome do cliente",
    "nome_completo": "Nome completo",
    "cpf": "",
    "cep": "",
    "rua": "",
    "numero": "",
    "complemento": "",
    "bairro": "",
    "cidade": "",
    "estado": ""
  }]
}
```

- `products` (opcional): cria produtos ausentes na rodada e atualiza o preço por unidade (`price`, ou `null` para sem preço) dos já existentes, combinando por `id` ou nome normalizado.
- `type`: `L` ou `M`; `qty`: inteiro de 1 a 10000; `extra`: booleano opcional por item.
- Até 2000 clientes/contatos e 500 itens por cliente. IDs limitados a 100 caracteres.
- Itens podem referenciar o produto por `productId` (ID local ou enviado em `products`) ou por `productName`.
- IDs de clientes precisam ser únicos em todas as compras; mantenha os IDs nos reenvios (ou o mesmo nome normalizado) para não duplicar fichas ou quebrar links existentes.
- Clientes e itens são mesclados por ID ou nome/produto+tipo: ausências não apagam registros locais. Valores locais de frete, taxas, entregas, telefone salvo e configurações da compra permanecem.
- Campos de contato são opcionais: omitidos preservam o valor salvo; texto vazio limpa o campo. O contato deve corresponder a um cliente enviado na mesma solicitação (por `client_id` ou `client_name`).
- CPF/endereço são salvos somente em `client_contacts`, nunca nos novos registros do JSON de pedidos. O indicador de envio pelo próprio cliente não é alterado.
- Pedidos e contatos são gravados em uma única transação. Conflito de edição retorna 409: reenvie a solicitação para ler e mesclar a versão atual.
- Resposta de sucesso: `{ "ok": true, "round_id": "...", "products_synced": 1, "clients_synced": 1, "contacts_synced": 1 }`.
- Erros: 400 entrada inválida; 401 token inválido; 404 rodada inexistente; 409 conflito; 413 corpo grande; 415 conteúdo não JSON; 422 produto ausente; 500 falha de gravação; 503 segredo ausente.

Chamadas devem partir do servidor do aplicativo de origem. Não coloque o segredo em páginas públicas ou no navegador. A rota não habilita chamadas de navegador entre origens (CORS).