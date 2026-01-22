import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  ValidationPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { CartService } from './cart.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { User } from 'generated/prisma';
import { AddToCartDto } from './dto/add-to-cart.dto';
import { IdParamDto } from 'src/common/dtos/id-param.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';

@Controller('cart')
@UseGuards(JwtAuthGuard)
export class CartController {
  constructor(private cartService: CartService) {}

  @Get()
  async getCart(@CurrentUser() user: User) {
    return this.cartService.getCart(user);
  }

  @Get('count')
  async getCartItemCount(@CurrentUser() user: User) {
    const count = await this.cartService.getCartItemCount(user);
    return { count };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async addToCart(
    @Body(ValidationPipe) dto: AddToCartDto,
    @CurrentUser() user: User,
  ) {
    return this.cartService.addToCart(dto, user);
  }

  @Patch(':id')
  async updateCartItem(
    @Param(ValidationPipe) params: IdParamDto,
    @Body(ValidationPipe) dto: UpdateCartItemDto,
    @CurrentUser() user: User,
  ) {
    return this.cartService.updateCartItem(params.id, dto, user);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async removeFromCart(
    @Param(ValidationPipe) params: IdParamDto,
    @CurrentUser() user: User,
  ) {
    return this.cartService.removeFromCart(params.id, user);
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  async clearCart(@CurrentUser() user: User) {
    return this.cartService.clearCart(user);
  }
}
