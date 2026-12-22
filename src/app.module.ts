import { Inject, Module, OnApplicationShutdown } from '@nestjs/common';
import { abrirBanco, Banco, BANCO } from './banco';
import { NotasController, PedidosController } from './conferencia/conferencia.controller';
import { ConferenciaService } from './conferencia/conferencia.service';

@Module({
  controllers: [PedidosController, NotasController],
  providers: [ConferenciaService, { provide: BANCO, useFactory: () => abrirBanco() }],
})
export class AppModule implements OnApplicationShutdown {
  constructor(@Inject(BANCO) private readonly banco: Banco) {}

  onApplicationShutdown() {
    return this.banco.fechar();
  }
}
