import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configurar } from './configurar';

async function iniciar() {
  const app = configurar(await NestFactory.create(AppModule));
  const porta = Number(process.env.PORT ?? 3000);
  await app.listen(porta);
  Logger.log(`Documentação em http://localhost:${porta}/docs`, 'Inicio');
}

void iniciar();
