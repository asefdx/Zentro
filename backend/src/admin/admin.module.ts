import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module.js';
import { AdminCustomersController } from './admin-customers.controller.js';
import { AdminCustomersService } from './admin-customers.service.js';
import { AdminOrdersController } from './admin-orders.controller.js';
import { AdminOrdersService } from './admin-orders.service.js';
import { AdminStatsController } from './admin-stats.controller.js';
import { AdminStatsService } from './admin-stats.service.js';

/**
 * Admin-only back office: orders, customers and dashboard numbers. Every controller here is
 * guarded by JwtAuthGuard + RolesGuard with @Roles('ADMIN'). Product, category and image admin
 * routes live in their own modules (Phases 5 and 6).
 */
@Module({
  imports: [OrdersModule],
  controllers: [AdminOrdersController, AdminCustomersController, AdminStatsController],
  providers: [AdminOrdersService, AdminCustomersService, AdminStatsService],
})
export class AdminModule {}
