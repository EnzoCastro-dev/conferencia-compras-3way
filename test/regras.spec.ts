import { conferir, SaldoItem } from '../src/conferencia/regras';

const saldo = (extra: Partial<SaldoItem> = {}): SaldoItem => ({
  material: 'A', preco: 10_000, recebido: 10_000, faturado: 0, ...extra,
});
const item = (extra = {}) => ({ material: 'A', quantidade: 10_000, preco: 10_000, ...extra });
const motivos = (s: SaldoItem[], i = [item()], cnpjNota = 'X') => conferir('X', cnpjNota, s, i).map((d) => d.motivo);

describe('conferir', () => {
  it('libera quando os três documentos batem', () => expect(motivos([saldo()])).toEqual([]));

  it('aceita exatamente 2% acima e bloqueia um centavo a mais', () => {
    expect(motivos([saldo()], [item({ preco: 10_200 })])).toEqual([]);
    expect(motivos([saldo()], [item({ preco: 10_201 })])).toEqual(['PRECO_ACIMA']);
  });

  it('aceita preço menor que o do pedido', () => expect(motivos([saldo()], [item({ preco: 9_000 })])).toEqual([]));

  it('desconta o que já foi faturado', () => {
    const [divergencia] = conferir('X', 'X', [saldo({ faturado: 4_000 })], [item()]);
    expect(divergencia).toEqual({
      motivo: 'QUANTIDADE_ACIMA_DO_RECEBIDO', material: 'A', esperado: '6', encontrado: '10',
    });
  });

  it('informa todas as divergências de uma vez', () => {
    const itens = [item({ preco: 20_000, quantidade: 11_000 }), item({ material: 'B' })];
    expect(motivos([saldo()], itens, 'Y')).toEqual([
      'FORNECEDOR_DIVERGENTE', 'PRECO_ACIMA', 'QUANTIDADE_ACIMA_DO_RECEBIDO', 'ITEM_FORA_DO_PEDIDO',
    ]);
  });
});
