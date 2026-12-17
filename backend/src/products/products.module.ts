import { Module } from '@nestjs/common';
import { AdminProductImagesController } from './images/admin-product-images.controller.js';
import { ProductImagesService } from './images/product-images.service.js';
import { AdminProductsController } from './admin-products.controller.js';
import { ProductsController } from './products.controller.js';
import { ProductsService } from './products.service.js';

@Module({
  controllers: [
    ProductsController,
    AdminProductsController,
    AdminProductImagesController,
  ],
  providers: [ProductsService, ProductImagesService],
  exports: [ProductsService],
})
export class ProductsModule {}
