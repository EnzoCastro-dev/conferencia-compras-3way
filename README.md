# Conferência de Compras (3-way match)

![testes](https://github.com/EnzoCastro-dev/conferencia-compras-3way/actions/workflows/testes.yml/badge.svg)

API que compara **pedido, recebimento e nota fiscal** antes de liberar um pagamento. Se o fornecedor cobrar mais caro ou cobrar algo que não chegou, a nota fica bloqueada até alguém tratar.

![Documentação da API](docs/swagger.png)

## Regras

| Situação | Resultado |
|---|---|
| Preço até 2% acima do pedido | Liberada |
| Preço mais de 2% acima | `PRECO_ACIMA` |
| Quantidade maior que o saldo recebido e ainda não faturado | `QUANTIDADE_ACIMA_DO_RECEBIDO` |
| Material que não está no pedido | `ITEM_FORA_DO_PEDIDO` |
| CNPJ diferente do pedido | `FORNECEDOR_DIVERGENTE` |

A nota mostra todas as divergências de uma vez. Uma nota bloqueada só é liberada com usuário e justificativa, que ficam gravados.

## Relação com o SAP MM

O projeto não usa SAP. Ele reproduz, de forma simplificada, o processo que o módulo MM atende:

| Neste projeto | Equivalente no SAP |
|---|---|
| `POST /pedidos` | ME21N, criação do pedido |
| `POST /pedidos/:numero/recebimentos` | MIGO, entrada de mercadoria |
| `POST /notas` | MIRO, verificação da fatura |
| `POST /notas/:id/liberacao` | MRBR, liberação de faturas bloqueadas |

## Como rodar

**Sem instalar banco**, com um Postgres embutido em memória:

```bash
npm install
npm run dev
```

**Com PostgreSQL**, via Docker:

```bash
docker compose up --build
```

A documentação interativa abre em `http://localhost:3000/docs`. Os testes rodam com `npm test`.

## Exemplo

Pedido de 100 chapas a R$ 184,00, com 60 entregues. A nota cobra 100 a R$ 199,90:

```json
{
  "status": "BLOQUEADA",
  "divergencias": [
    { "motivo": "PRECO_ACIMA", "material": "CHAPA-2MM", "esperado": "184.00", "encontrado": "199.90" },
    { "motivo": "QUANTIDADE_ACIMA_DO_RECEBIDO", "material": "CHAPA-2MM", "esperado": "60", "encontrado": "100" }
  ]
}
```

## Decisões

- **Números inteiros:** preço em centavos e quantidade em milésimos evitam erro de arredondamento.
- **Trava no pedido:** `SELECT ... FOR UPDATE` impede que duas notas simultâneas usem o mesmo saldo. Há um teste para isso.
- **Regras separadas:** `regras.ts` não conhece banco nem HTTP, então é simples de testar e alterar.
- **Os mesmos testes em dois bancos:** o CI roda com o Postgres embutido e com um PostgreSQL real.

## Limitações

Não tem login: o usuário da liberação vem no corpo da requisição. Antes de um uso real, seria preciso autenticação, permissão por perfil e migrações de banco versionadas.
