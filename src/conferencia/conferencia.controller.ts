import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConferenciaService } from './conferencia.service';
import { CriarPedidoDto, LancarNotaDto, LiberarNotaDto, ReceberDto } from './dto';

@ApiTags('Pedidos')
@Controller('pedidos')
export class PedidosController {
  constructor(private readonly servico: ConferenciaService) {}

  @Post()
  @ApiOperation({ summary: 'Cria um pedido de compra' })
  criar(@Body() dto: CriarPedidoDto) {
    return this.servico.criarPedido(dto);
  }

  @Get(':numero')
  @ApiOperation({ summary: 'Mostra o pedido com os saldos recebido e faturado' })
  buscar(@Param('numero') numero: string) {
    return this.servico.buscarPedido(numero);
  }

  @Post(':numero/recebimentos')
  @ApiOperation({ summary: 'Registra a entrada de mercadoria' })
  receber(@Param('numero') numero: string, @Body() dto: ReceberDto) {
    return this.servico.receber(numero, dto);
  }
}

@ApiTags('Notas fiscais')
@Controller('notas')
export class NotasController {
  constructor(private readonly servico: ConferenciaService) {}

  @Post()
  @ApiOperation({ summary: 'Lança a nota e faz a conferência automática' })
  lancar(@Body() dto: LancarNotaDto) {
    return this.servico.lancarNota(dto);
  }

  @Get('bloqueadas')
  @ApiOperation({ summary: 'Lista as notas que aguardam tratamento' })
  bloqueadas() {
    return this.servico.listarBloqueadas();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Consulta uma nota e suas divergências' })
  buscar(@Param('id', ParseIntPipe) id: number) {
    return this.servico.buscarNota(id);
  }

  @Post(':id/liberacao')
  @HttpCode(200)
  @ApiOperation({ summary: 'Libera uma nota bloqueada, com justificativa' })
  liberar(@Param('id', ParseIntPipe) id: number, @Body() dto: LiberarNotaDto) {
    return this.servico.liberar(id, dto);
  }
}
