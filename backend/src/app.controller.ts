import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AppService } from './app.service.js';

@ApiTags('Health')
@Controller('health')
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @ApiOperation({ summary: 'API health check' })
  getHealth(): { status: string; service: string } {
    return this.appService.getHealth();
  }

  @Get('db')
  @ApiOperation({ summary: 'Database connectivity check' })
  getDatabaseHealth(): Promise<{ status: string; database: string }> {
    return this.appService.getDatabaseHealth();
  }
}
