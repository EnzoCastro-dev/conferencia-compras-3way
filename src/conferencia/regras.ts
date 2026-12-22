/** Regras puras do 3-way match: sem banco e sem HTTP, fáceis de testar. */

/** Tolerância de preço em centésimos de ponto percentual: 200 = 2%. */
export const TOLERANCIA_PRECO = 200;

export type Motivo = 'FORNECEDOR_DIVERGENTE' | 'ITEM_FORA_DO_PEDIDO' | 'PRECO_ACIMA' | 'QUANTIDADE_ACIMA_DO_RECEBIDO';

export interface Divergencia {
  motivo: Motivo;
  material?: string;
  esperado?: string;
  encontrado?: string;
}

/** Preço em centavos, quantidades em milésimos. */
export interface SaldoItem {
  material: string;
  preco: number;
  recebido: number;
  faturado: number;
}

export interface ItemNota {
  material: string;
  quantidade: number;
  preco: number;
}

const reais = (centavos: number) => (centavos / 100).toFixed(2);
const unidades = (milesimos: number) => String(milesimos / 1000);

export function conferir(
  cnpjPedido: string,
  cnpjNota: string,
  saldos: SaldoItem[],
  itens: ItemNota[],
  tolerancia = TOLERANCIA_PRECO,
): Divergencia[] {
  const divergencias: Divergencia[] = [];
  if (cnpjPedido !== cnpjNota) {
    divergencias.push({ motivo: 'FORNECEDOR_DIVERGENTE', esperado: cnpjPedido, encontrado: cnpjNota });
  }
  const porMaterial = new Map(saldos.map((s) => [s.material, s]));

  for (const item of itens) {
    const { material } = item;
    const saldo = porMaterial.get(material);
    if (!saldo) {
      divergencias.push({ motivo: 'ITEM_FORA_DO_PEDIDO', material });
      continue;
    }
    // Multiplica em vez de dividir para comparar só números inteiros.
    if (item.preco * 10_000 > saldo.preco * (10_000 + tolerancia)) {
      divergencias.push({
        motivo: 'PRECO_ACIMA',
        material,
        esperado: reais(saldo.preco),
        encontrado: reais(item.preco),
      });
    }
    const disponivel = saldo.recebido - saldo.faturado;
    if (item.quantidade > disponivel) {
      divergencias.push({
        motivo: 'QUANTIDADE_ACIMA_DO_RECEBIDO',
        material,
        esperado: unidades(Math.max(disponivel, 0)),
        encontrado: unidades(item.quantidade),
      });
    }
  }
  return divergencias;
}
