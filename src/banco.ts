import { Logger } from '@nestjs/common';
import { PGlite } from '@electric-sql/pglite';
import { Pool } from 'pg';

export const BANCO = Symbol('BANCO');

export type Linha = Record<string, any>;
export type Consultar = (sql: string, parametros?: unknown[]) => Promise<Linha[]>;

export interface Banco {
  consultar: Consultar;
  transacao<T>(executar: (consultar: Consultar) => Promise<T>): Promise<T>;
  fechar(): Promise<void>;
}

/** Dinheiro em centavos e quantidade em milésimos: inteiros, sem erro de arredondamento. */
const ESQUEMA = `
  CREATE TABLE IF NOT EXISTS pedidos (
    numero TEXT PRIMARY KEY,
    fornecedor_cnpj TEXT NOT NULL,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS itens_pedido (
    pedido TEXT NOT NULL REFERENCES pedidos(numero),
    material TEXT NOT NULL,
    quantidade INTEGER NOT NULL CHECK (quantidade > 0),
    preco INTEGER NOT NULL CHECK (preco > 0),
    PRIMARY KEY (pedido, material)
  );
  CREATE TABLE IF NOT EXISTS recebimentos (
    id SERIAL PRIMARY KEY,
    pedido TEXT NOT NULL,
    material TEXT NOT NULL,
    quantidade INTEGER NOT NULL CHECK (quantidade > 0),
    recebido_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (pedido, material) REFERENCES itens_pedido(pedido, material)
  );
  CREATE TABLE IF NOT EXISTS notas (
    id SERIAL PRIMARY KEY,
    fornecedor_cnpj TEXT NOT NULL,
    numero TEXT NOT NULL,
    pedido TEXT NOT NULL REFERENCES pedidos(numero),
    status TEXT NOT NULL CHECK (status IN ('LIBERADA', 'BLOQUEADA', 'LIBERADA_MANUALMENTE')),
    divergencias JSONB NOT NULL,
    liberada_por TEXT,
    justificativa TEXT,
    criada_em TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (fornecedor_cnpj, numero)
  );
  CREATE TABLE IF NOT EXISTS itens_nota (
    nota INTEGER NOT NULL REFERENCES notas(id),
    material TEXT NOT NULL,
    quantidade INTEGER NOT NULL CHECK (quantidade > 0),
    preco INTEGER NOT NULL CHECK (preco > 0),
    PRIMARY KEY (nota, material)
  );
`;

/** Com DATABASE_URL usa PostgreSQL; sem ela, um Postgres embutido em memória (demonstração e testes). */
export async function abrirBanco(url = process.env.DATABASE_URL): Promise<Banco> {
  if (!url) {
    const db = new PGlite();
    await db.exec(ESQUEMA);
    return {
      consultar: async (sql, p) => (await db.query<Linha>(sql, p)).rows,
      transacao: (executar) => db.transaction((tx) => executar(async (sql, p) => (await tx.query<Linha>(sql, p)).rows)),
      fechar: () => db.close(),
    };
  }

  const pool = new Pool({ connectionString: url });
  pool.on('error', (erro) => new Logger('Banco').error(erro.message));
  await pool.query(ESQUEMA);
  return {
    consultar: async (sql, p) => (await pool.query(sql, p)).rows,
    async transacao(executar) {
      const cliente = await pool.connect();
      try {
        await cliente.query('BEGIN');
        const retorno = await executar(async (sql, p) => (await cliente.query(sql, p)).rows);
        await cliente.query('COMMIT');
        return retorno;
      } catch (erro) {
        await cliente.query('ROLLBACK');
        throw erro;
      } finally {
        cliente.release();
      }
    },
    fechar: () => pool.end(),
  };
}
