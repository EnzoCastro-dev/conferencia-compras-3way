import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** Usada pela aplicação e pelos testes, para os dois rodarem com a mesma configuração. */
export function configurar(app: INestApplication): INestApplication {
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableShutdownHooks();
  const documento = new DocumentBuilder()
    .setTitle('Conferência de Compras (3-way match)')
    .setDescription('Compara pedido, recebimento e nota fiscal antes de liberar o pagamento.')
    .setVersion('1.0')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, documento));
  return app;
}
