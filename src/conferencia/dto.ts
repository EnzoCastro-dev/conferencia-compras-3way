import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, ArrayUnique, IsNotEmpty, IsNumber, IsString, Length, Matches, Max, MaxLength, Min, MinLength,
  ValidateNested,
} from 'class-validator';

const CNPJ = /^[0-9A-Z]{12}\d{2}$/; // aceita também o CNPJ alfanumérico

export class ItemQuantidadeDto {
  @ApiProperty({ example: 'CHAPA-2MM' })
  @IsString() @IsNotEmpty() @MaxLength(40)
  material: string;

  @ApiProperty({ example: 100 })
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) @Max(1_000_000)
  quantidade: number;
}

export class ItemComPrecoDto extends ItemQuantidadeDto {
  @ApiProperty({ example: 184.0, description: 'Preço unitário em reais' })
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(10_000_000)
  precoUnitario: number;
}

export class CriarPedidoDto {
  @ApiProperty({ example: '4500001001' })
  @IsString() @Length(1, 20)
  numero: string;

  @ApiProperty({ example: '00000000000191' })
  @Matches(CNPJ, { message: 'fornecedorCnpj deve ter 14 caracteres, sem pontuação' })
  fornecedorCnpj: string;

  @ApiProperty({ type: [ItemComPrecoDto] })
  @ValidateNested({ each: true }) @Type(() => ItemComPrecoDto)
  @ArrayMinSize(1) @ArrayMaxSize(200)
  @ArrayUnique((i: ItemComPrecoDto) => i?.material, { message: 'material repetido no pedido' })
  itens: ItemComPrecoDto[];
}

export class ReceberDto {
  @ApiProperty({ type: [ItemQuantidadeDto] })
  @ValidateNested({ each: true }) @Type(() => ItemQuantidadeDto)
  @ArrayMinSize(1) @ArrayMaxSize(200)
  @ArrayUnique((i: ItemQuantidadeDto) => i?.material, { message: 'material repetido no recebimento' })
  itens: ItemQuantidadeDto[];
}

export class LancarNotaDto {
  @ApiProperty({ example: '1234' })
  @IsString() @Length(1, 20)
  numero: string;

  @ApiProperty({ example: '4500001001' })
  @IsString() @Length(1, 20)
  pedido: string;

  @ApiProperty({ example: '00000000000191' })
  @Matches(CNPJ, { message: 'fornecedorCnpj deve ter 14 caracteres, sem pontuação' })
  fornecedorCnpj: string;

  @ApiProperty({ type: [ItemComPrecoDto] })
  @ValidateNested({ each: true }) @Type(() => ItemComPrecoDto)
  @ArrayMinSize(1) @ArrayMaxSize(200)
  @ArrayUnique((i: ItemComPrecoDto) => i?.material, { message: 'material repetido na nota' })
  itens: ItemComPrecoDto[];
}

export class LiberarNotaDto {
  @ApiProperty({ example: 'gerente.suprimentos' })
  @IsString() @Length(3, 80)
  usuario: string;

  @ApiProperty({ example: 'Reajuste de preço acordado com o fornecedor em contrato.' })
  @IsString() @MinLength(15) @MaxLength(500)
  justificativa: string;
}
