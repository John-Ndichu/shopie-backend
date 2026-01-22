import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductDto } from './dto/create-product.dto';
import { User, UserRole, Product, Prisma } from 'generated/prisma';
import { ProductQueryDto } from './dto/product-query.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { PaginatedResult } from 'src/common/types/api-response.type';

//  response type for deletion
export interface DeleteResponse {
  message: string;
}

@Injectable()
export class ProductService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateProductDto, user: User) {
    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can create products');
    }

    const product = await this.prisma.product.create({
      data: {
        ...dto,
      },
    });

    return product;
  }

  async findAll(query: ProductQueryDto): Promise<PaginatedResult<Product>> {
    // Set default values for pagination
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;

    const {
      category,
      minPrice,
      maxPrice,
      inStock,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      search,
    } = query;

    // Build where clause with proper typing
    const where: Prisma.ProductWhereInput = {
      isActive: true,
    };

    // Fixed: Use query.search instead of this.search
    if (search) {
      where.OR = [
        {
          name: {
            contains: search,
            mode: 'insensitive',
          },
        },
        {
          description: {
            contains: search,
            mode: 'insensitive',
          },
        },
      ];
    }

    if (category) {
      // If you add categories later, filter by category
      // where.category = category;
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      where.price = {};
      if (minPrice !== undefined) where.price.gte = minPrice;
      if (maxPrice !== undefined) where.price.lte = maxPrice;
    }

    if (inStock !== undefined) {
      if (inStock) {
        where.stockQuantity = { gt: 0 };
      } else {
        where.stockQuantity = { lte: 0 };
      }
    }

    // Build orderBy with proper typing
    const orderBy: Prisma.ProductOrderByWithRelationInput = {
      [sortBy]: sortOrder,
    };

    // Get total count
    const total = await this.prisma.product.count({ where });

    // Get products
    const products = await this.prisma.product.findMany({
      where,
      orderBy,
      skip,
      take: limit,
    });

    const totalPages = Math.ceil(total / limit);

    return {
      data: products,
      meta: {
        total,
        page,
        limit,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    };
  }

  async findOne(id: string) {
    const product = await this.prisma.product.findFirst({
      where: {
        id,
        isActive: true,
      },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return product;
  }

  async update(id: string, dto: UpdateProductDto, user: User) {
    const product = await this.prisma.product.findUnique({
      where: { id },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    // Check if product is active
    if (!product.isActive) {
      throw new NotFoundException('Product not found');
    }

    // Only admin can update product
    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('You can only update products');
    }

    const updatedProduct = await this.prisma.product.update({
      where: { id },
      data: dto,
    });

    return updatedProduct;
  }

  async remove(id: string, user: User): Promise<DeleteResponse> {
    const product = await this.prisma.product.findUnique({
      where: { id },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    // Check if product is already deleted (soft delete)
    if (!product.isActive) {
      throw new NotFoundException('Product not found');
    }

    // Only admin can delete
    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('You can only delete products');
    }

    // Soft delete
    await this.prisma.product.update({
      where: { id },
      data: { isActive: false },
    });

    return { message: 'Product deleted successfully' };
  }

  async search(searchTerm: string, limit: number = 10) {
    if (!searchTerm.trim()) {
      throw new BadRequestException('Search term is required');
    }

    const products = await this.prisma.product.findMany({
      where: {
        isActive: true,
        OR: [
          {
            name: {
              contains: searchTerm,
              mode: 'insensitive',
            },
          },
          {
            description: {
              contains: searchTerm,
              mode: 'insensitive',
            },
          },
        ],
      },
      take: limit,
      orderBy: {
        createdAt: 'desc',
      },
    });

    return products;
  }

  async updateStock(
    id: string,
    quantity: number,
    operation: 'increase' | 'decrease',
  ): Promise<Product> {
    // Validate quantity
    if (quantity <= 0) {
      throw new BadRequestException('Quantity must be greater than 0');
    }

    const product = await this.prisma.product.findUnique({
      where: { id },
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    // Check if product is active
    if (!product.isActive) {
      throw new NotFoundException('Product not found');
    }

    let newQuantity: number;
    if (operation === 'increase') {
      newQuantity = product.stockQuantity + quantity;
    } else {
      newQuantity = product.stockQuantity - quantity;
      if (newQuantity < 0) {
        throw new BadRequestException('Insufficient stock quantity');
      }
    }

    const updatedProduct = await this.prisma.product.update({
      where: { id },
      data: { stockQuantity: newQuantity },
    });

    return updatedProduct;
  }
}
