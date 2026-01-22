import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
  ValidationPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { DeleteResponse, ProductService } from './products.service';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { CreateProductDto } from './dto/create-product.dto';
import { User, UserRole } from 'generated/prisma';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { ProductQueryDto } from './dto/product-query.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { Roles } from 'src/common/decorators/roles.decorators';
import { Public } from 'src/common/decorators/public.decorator';
import { IdParamDto } from 'src/common/dtos/id-param.dto';

@Controller('products')
export class ProductController {
  constructor(private readonly productService: ProductService) {}

  @Post()
  @Roles(UserRole.ADMIN)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body(ValidationPipe) createProductDto: CreateProductDto,
    @CurrentUser() user: User,
  ) {
    return this.productService.create(createProductDto, user);
  }

  @Get()
  @Public()
  async findAll(@Query(ValidationPipe) query: ProductQueryDto) {
    return this.productService.findAll(query);
  }

  @Get('search')
  @Public()
  async search(@Query('q') searchTerm: string, @Query('limit') limit?: string) {
    const limitNum = limit ? parseInt(limit, 10) : 10;
    return this.productService.search(searchTerm, limitNum);
  }

  @Get(':id')
  @Public()
  async findOne(@Param(ValidationPipe) params: IdParamDto) {
    return this.productService.findOne(params.id);
  }

  @Patch(':id')
  @Roles(UserRole.ADMIN)
  @UseGuards(JwtAuthGuard, RolesGuard)
  async update(
    @Param(ValidationPipe) params: IdParamDto,
    @Body(ValidationPipe) updateProductDto: UpdateProductDto,
    @CurrentUser() user: User,
  ) {
    return this.productService.update(params.id, updateProductDto, user);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @HttpCode(HttpStatus.OK)
  async remove(
    @Param(ValidationPipe) params: IdParamDto,
    @CurrentUser() user: User,
  ): Promise<DeleteResponse> {
    return this.productService.remove(params.id, user);
  }
}
