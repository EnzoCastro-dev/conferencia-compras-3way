import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Banco, BANCO, Consultar } from '../banco';
import { CriarPedidoDto, LancarNotaDto, LiberarNotaDto, ReceberDto } from './dto';
import { conferir, SaldoItem } from './regras';

const centavos = (valor: number) => Math.round(valor * 100);
const milesimos = (valor: number) => Math.round(valor * 1000);
const VIOLACAO_UNICIDADE = '23505';

const NOTA = `SELECT id, numero, pedido, fornecedor_cnpj AS "fornecedorCnpj", status, divergencias,
  liberada_por AS "liberadaPor", justificativa, criada_em AS "criadaEm" FROM notas`;

@Injectable()
export class ConferenciaService {
  constructor(@Inject(BANCO) private readonly banco: Banco) {}

  async criarPedido(dto: CriarPedidoDto) {
    await this.semDuplicar(`Pedido ${dto.numero} já existe`, () =>
      this.banco.transacao(async (consultar) => {
        await consultar('INSERT INTO pedidos (numero, fornecedor_cnpj) VALUES ($1, $2)', [dto.numero, dto.fornecedorCnpj]);
        for (const i of dto.itens) {
          await consultar('INSERT INTO itens_pedido (pedido, material, quantidade, preco) VALUES ($1, $2, $3, $4)', [
            dto.numero, i.material, milesimos(i.quantidade), centavos(i.precoUnitario),
          ]);
        }
      }),
    );
    return this.buscarPedido(dto.numero);
  }

  async buscarPedido(numero: string) {
    const [pedido] = await this.banco.consultar('SELECT * FROM pedidos WHERE numero = $1', [numero]);
    if (!pedido) throw new NotFoundException(`Pedido ${numero} não encontrado`);
    const saldos = await this.saldos(this.banco.consultar, numero);
    return {
      numero,
      fornecedorCnpj: pedido.fornecedor_cnpj,
      itens: saldos.map((s) => ({
        material: s.material,
        precoUnitario: s.preco / 100,
        pedido: s.pedido / 1000,
        recebido: s.recebido / 1000,
        faturado: s.faturado / 1000,
      })),
    };
  }

  async receber(numero: string, dto: ReceberDto) {
    await this.banco.transacao(async (consultar) => {
      await this.travarPedido(consultar, numero);
      const saldos = new Map((await this.saldos(consultar, numero)).map((s) => [s.material, s]));
      for (const i of dto.itens) {
        const saldo = saldos.get(i.material);
        if (!saldo) throw new BadRequestException(`Material ${i.material} não está no pedido`);
        const aberto = saldo.pedido - saldo.recebido;
        if (milesimos(i.quantidade) > aberto) {
          throw new BadRequestException(`Material ${i.material}: saldo a receber é ${aberto / 1000}`);
        }
        await consultar('INSERT INTO recebimentos (pedido, material, quantidade) VALUES ($1, $2, $3)', [
          numero, i.material, milesimos(i.quantidade),
        ]);
      }
    });
    return this.buscarPedido(numero);
  }

  async lancarNota(dto: LancarNotaDto) {
    const id = await this.semDuplicar(`Nota ${dto.numero} deste fornecedor já foi lançada`, () =>
      this.banco.transacao(async (consultar) => {
        const pedido = await this.travarPedido(consultar, dto.pedido);
        const itens = dto.itens.map((i) => ({
          material: i.material,
          quantidade: milesimos(i.quantidade),
          preco: centavos(i.precoUnitario),
        }));
        const divergencias = conferir(
          pedido.fornecedor_cnpj, dto.fornecedorCnpj, await this.saldos(consultar, dto.pedido), itens,
        );
        const [nota] = await consultar(
          `INSERT INTO notas (fornecedor_cnpj, numero, pedido, status, divergencias)
           VALUES ($1, $2, $3, $4, $5::jsonb) RETURNING id`,
          [dto.fornecedorCnpj, dto.numero, dto.pedido, divergencias.length ? 'BLOQUEADA' : 'LIBERADA', JSON.stringify(divergencias)],
        );
        for (const i of itens) {
          await consultar('INSERT INTO itens_nota (nota, material, quantidade, preco) VALUES ($1, $2, $3, $4)', [
            nota.id, i.material, i.quantidade, i.preco,
          ]);
        }
        return nota.id as number;
      }),
    );
    return this.buscarNota(id);
  }

  async buscarNota(id: number) {
    const [nota] = await this.banco.consultar(`${NOTA} WHERE id = $1`, [id]);
    if (!nota) throw new NotFoundException(`Nota ${id} não encontrada`);
    return nota;
  }

  listarBloqueadas() {
    return this.banco.consultar(`${NOTA} WHERE status = 'BLOQUEADA' ORDER BY criada_em, id`);
  }

  async liberar(id: number, dto: LiberarNotaDto) {
    // A condição de status no UPDATE impede duas liberações ao mesmo tempo.
    const [liberada] = await this.banco.consultar(
      `UPDATE notas SET status = 'LIBERADA_MANUALMENTE', liberada_por = $2, justificativa = $3
       WHERE id = $1 AND status = 'BLOQUEADA' RETURNING id`,
      [id, dto.usuario, dto.justificativa],
    );
    const nota = await this.buscarNota(id);
    if (!liberada) throw new ConflictException(`Nota ${id} não está bloqueada (status ${nota.status})`);
    return nota;
  }

  /** Trava o pedido: duas notas simultâneas não podem consumir o mesmo saldo. */
  private async travarPedido(consultar: Consultar, numero: string) {
    const [pedido] = await consultar('SELECT * FROM pedidos WHERE numero = $1 FOR UPDATE', [numero]);
    if (!pedido) throw new NotFoundException(`Pedido ${numero} não encontrado`);
    return pedido;
  }

  /** Nota bloqueada não consome saldo; só as liberadas contam como faturadas. */
  private async saldos(consultar: Consultar, numero: string): Promise<(SaldoItem & { pedido: number })[]> {
    const linhas = await consultar(
      `SELECT i.material, i.preco, i.quantidade AS pedido,
         COALESCE((SELECT SUM(r.quantidade) FROM recebimentos r
                   WHERE r.pedido = i.pedido AND r.material = i.material), 0) AS recebido,
         COALESCE((SELECT SUM(n.quantidade) FROM itens_nota n JOIN notas f ON f.id = n.nota
                   WHERE f.pedido = i.pedido AND n.material = i.material AND f.status <> 'BLOQUEADA'), 0) AS faturado
       FROM itens_pedido i WHERE i.pedido = $1 ORDER BY i.material`,
      [numero],
    );
    // SUM volta como texto no driver pg.
    return linhas.map((l) => ({
      material: l.material,
      preco: l.preco,
      pedido: l.pedido,
      recebido: Number(l.recebido),
      faturado: Number(l.faturado),
    }));
  }

  private async semDuplicar<T>(mensagem: string, executar: () => Promise<T>): Promise<T> {
    try {
      return await executar();
    } catch (erro) {
      if ((erro as { code?: string }).code === VIOLACAO_UNICIDADE) throw new ConflictException(mensagem);
      throw erro;
    }
  }
}
