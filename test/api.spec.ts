import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configurar } from '../src/configurar';

const CNPJ = '00000000000191';
let app: INestApplication;
let sequencia = 0;

const post = (rota: string, corpo: object) => request(app.getHttpServer()).post(rota).send(corpo);
const get = (rota: string) => request(app.getHttpServer()).get(rota);

/** Pedido de 10 unidades a R$ 100,00, com `recebido` unidades já entregues. */
async function novoPedido(recebido = 10) {
  const numero = `P${process.pid}-${Date.now()}-${++sequencia}`.slice(-20);
  await post('/pedidos', {
    numero, fornecedorCnpj: CNPJ, itens: [{ material: 'A', quantidade: 10, precoUnitario: 100 }],
  }).expect(201);
  if (recebido) await post(`/pedidos/${numero}/recebimentos`, { itens: [{ material: 'A', quantidade: recebido }] }).expect(201);
  return numero;
}
const nota = (pedido: string, sufixo: string, extra = {}) => ({
  numero: `${pedido.slice(-17)}-${sufixo}`, pedido, fornecedorCnpj: CNPJ,
  itens: [{ material: 'A', quantidade: 10, precoUnitario: 100, ...extra }],
});

beforeAll(async () => {
  const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = await configurar(modulo.createNestApplication()).init();
}, 60_000);
afterAll(() => app?.close());

describe('API de conferência', () => {
  it('libera a nota correta e atualiza o saldo', async () => {
    const pedido = await novoPedido();
    const { body } = await post('/notas', nota(pedido, '1')).expect(201);
    expect(body).toMatchObject({ status: 'LIBERADA', divergencias: [] });
    expect((await get(`/pedidos/${pedido}`)).body.itens[0]).toMatchObject({ pedido: 10, recebido: 10, faturado: 10 });
  });

  it('bloqueia, lista e libera com justificativa uma única vez', async () => {
    const { body } = await post('/notas', nota(await novoPedido(), '1', { precoUnitario: 150 })).expect(201);
    expect(body.status).toBe('BLOQUEADA');
    expect((await get('/notas/bloqueadas')).body.map((n: { id: number }) => n.id)).toContain(body.id);

    const liberacao = { usuario: 'gerente', justificativa: 'Reajuste previsto em contrato.' };
    const { body: liberada } = await post(`/notas/${body.id}/liberacao`, liberacao).expect(200);
    expect(liberada).toMatchObject({ status: 'LIBERADA_MANUALMENTE', liberadaPor: 'gerente' });
    await post(`/notas/${body.id}/liberacao`, liberacao).expect(409);
  });

  it('não deixa duas notas simultâneas usarem o mesmo saldo', async () => {
    const pedido = await novoPedido();
    const respostas = await Promise.all([post('/notas', nota(pedido, '1')), post('/notas', nota(pedido, '2'))]);
    expect(respostas.map((r) => r.body.status).sort()).toEqual(['BLOQUEADA', 'LIBERADA']);
  });

  it('recusa nota duplicada', async () => {
    const corpo = nota(await novoPedido(), '1');
    await post('/notas', corpo).expect(201);
    await post('/notas', corpo).expect(409);
  });

  it('recusa recebimento acima do pedido sem gravar nada', async () => {
    const pedido = await novoPedido(0);
    await post(`/pedidos/${pedido}/recebimentos`, { itens: [{ material: 'A', quantidade: 10.5 }] }).expect(400);
    expect((await get(`/pedidos/${pedido}`)).body.itens[0].recebido).toBe(0);
  });

  it('valida a entrada', async () => {
    await post('/pedidos', { numero: '1', fornecedorCnpj: '123', itens: [] }).expect(400);
    await get('/pedidos/nao-existe').expect(404);
  });
});
