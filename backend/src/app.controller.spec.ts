import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaService } from './prisma/prisma.service.js';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService, { provide: PrismaService, useValue: {} }],
    }).compile();
    appController = app.get<AppController>(AppController);
  });

  it('returns ok health status', () => {
    expect(appController.getHealth()).toEqual({
      status: 'ok',
      service: 'zentro-backend',
    });
  });
});
