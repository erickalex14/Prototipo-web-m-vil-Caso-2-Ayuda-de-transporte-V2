import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppController, PruebasController } from './app.controller';

@Module({ controllers: [AppController, PruebasController] })
class AppModule {}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  await app.listen(process.env.PORT ?? 3001);
  console.log(`API lista en http://localhost:${process.env.PORT ?? 3001}/api`);
}
bootstrap();
