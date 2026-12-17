import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CategoriesService } from './categories.service.js';

@ApiTags('Categories')
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @ApiOperation({ summary: 'List all categories with their active product counts' })
  @ApiOkResponse({ description: 'All categories, sorted by name' })
  async findAll() {
    return { data: await this.categories.findAll() };
  }
}
