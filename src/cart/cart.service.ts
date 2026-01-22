import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProductService } from 'src/products/products.service';
import { User, Prisma } from 'generated/prisma';
import { AddToCartDto } from './dto/add-to-cart.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';
import { Decimal } from '@prisma/client/runtime/library';

type CartWithItems = Prisma.CartGetPayload<{
  include: {
    items: {
      include: {
        product: {
          select: {
            id: true;
            name: true;
            shortDescription: true;
            price: true;
            imageUrl: true;
            stockQuantity: true;
            isActive: true;
          };
        };
      };
    };
  };
}>;

type CartItemWithProduct = Prisma.CartItemGetPayload<{
  include: {
    product: {
      select: {
        id: true;
        name: true;
        price: true;
        imageUrl: true;
      };
    };
  };
}>;

export interface CartResponse {
  id: string;
  items: CartWithItems['items'];
  itemCount: number;
  total: string;
  updatedAt: Date;
}

export interface CartItemResponse {
  message: string;
  cartItem: CartItemWithProduct;
}

@Injectable()
export class CartService {
  constructor(
    private prisma: PrismaService,
    private productService: ProductService,
  ) {}

  async getCart(user: User): Promise<CartResponse> {
    let cart: CartWithItems | null;

    cart = await this.prisma.cart.findUnique({
      where: { userId: user.id },
      include: {
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                shortDescription: true,
                price: true,
                imageUrl: true,
                stockQuantity: true,
                isActive: true,
              },
            },
          },
        },
      },
    });

    if (!cart) {
      cart = await this.prisma.cart.create({
        data: { userId: user.id },
        include: {
          items: {
            include: {
              product: {
                select: {
                  id: true,
                  name: true,
                  shortDescription: true,
                  price: true,
                  imageUrl: true,
                  stockQuantity: true,
                  isActive: true,
                },
              },
            },
          },
        },
      });
    }

    const total = cart.items.reduce((sum, item) => {
      const price =
        item.product.price instanceof Decimal
          ? item.product.price.toNumber()
          : Number(item.product.price);
      return sum + price * item.quantity;
    }, 0);

    const activeItems = cart.items.filter((item) => item.product.isActive);

    return {
      id: cart.id,
      items: activeItems,
      itemCount: activeItems.reduce((sum, item) => sum + item.quantity, 0),
      total: total.toFixed(2),
      updatedAt: cart.updatedAt,
    };
  }

  async addToCart(dto: AddToCartDto, user: User): Promise<CartItemResponse> {
    const product = await this.prisma.product.findFirst({
      where: {
        id: dto.productId,
        isActive: true,
      },
    });

    if (!product) {
      throw new NotFoundException('Product not found or inactive');
    }

    if (product.stockQuantity < dto.quantity) {
      throw new BadRequestException(
        `Insufficient stock. Available: ${product.stockQuantity}, Requested: ${dto.quantity}`,
      );
    }

    let cart = await this.prisma.cart.findUnique({
      where: { userId: user.id },
    });

    if (!cart) {
      cart = await this.prisma.cart.create({
        data: { userId: user.id },
      });
    }

    const existingCartItem = await this.prisma.cartItem.findUnique({
      where: {
        cartId_productId: {
          cartId: cart.id,
          productId: dto.productId,
        },
      },
    });

    let cartItem: CartItemWithProduct;

    if (existingCartItem) {
      const newQuantity = existingCartItem.quantity + dto.quantity;

      if (newQuantity > product.stockQuantity) {
        throw new BadRequestException(
          `Cannot add more items. Current in cart: ${existingCartItem.quantity}, Available stock: ${product.stockQuantity}`,
        );
      }

      cartItem = await this.prisma.cartItem.update({
        where: { id: existingCartItem.id },
        data: { quantity: newQuantity },
        include: {
          product: {
            select: {
              id: true,
              name: true,
              price: true,
              imageUrl: true,
            },
          },
        },
      });
    } else {
      cartItem = await this.prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId: dto.productId,
          quantity: dto.quantity,
        },
        include: {
          product: {
            select: {
              id: true,
              name: true,
              price: true,
              imageUrl: true,
            },
          },
        },
      });
    }

    await this.productService.updateStock(
      dto.productId,
      dto.quantity,
      'decrease',
    );

    return {
      message: 'Item added to cart successfully',
      cartItem,
    };
  }

  async updateCartItem(
    cartItemId: string,
    dto: UpdateCartItemDto,
    user: User,
  ): Promise<CartItemResponse> {
    const cartItem = await this.prisma.cartItem.findUnique({
      where: { id: cartItemId },
      include: {
        cart: true,
        product: true,
      },
    });

    if (!cartItem) {
      throw new NotFoundException('Cart item not found');
    }

    if (cartItem.cart.userId !== user.id) {
      throw new ForbiddenException('You can only update your own cart items');
    }

    const quantityDifference = dto.quantity - cartItem.quantity;

    if (quantityDifference > 0) {
      if (cartItem.product.stockQuantity < quantityDifference) {
        throw new BadRequestException(
          `Insufficient stock. Available: ${cartItem.product.stockQuantity}`,
        );
      }
      await this.productService.updateStock(
        cartItem.productId,
        quantityDifference,
        'decrease',
      );
    } else if (quantityDifference < 0) {
      await this.productService.updateStock(
        cartItem.productId,
        Math.abs(quantityDifference),
        'increase',
      );
    }

    const updatedCartItem = await this.prisma.cartItem.update({
      where: { id: cartItemId },
      data: { quantity: dto.quantity },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            price: true,
            imageUrl: true,
          },
        },
      },
    });

    return {
      message: 'Cart item updated successfully',
      cartItem: updatedCartItem,
    };
  }

  async removeFromCart(
    cartItemId: string,
    user: User,
  ): Promise<{ message: string }> {
    const cartItem = await this.prisma.cartItem.findUnique({
      where: { id: cartItemId },
      include: {
        cart: true,
        product: true,
      },
    });

    if (!cartItem) {
      throw new NotFoundException('Cart item not found');
    }

    if (cartItem.cart.userId !== user.id) {
      throw new ForbiddenException('You can only remove your own cart items');
    }

    await this.productService.updateStock(
      cartItem.productId,
      cartItem.quantity,
      'increase',
    );

    await this.prisma.cartItem.delete({
      where: { id: cartItemId },
    });

    return { message: 'Item removed from cart successfully' };
  }

  async clearCart(user: User): Promise<{ message: string }> {
    const cart = await this.prisma.cart.findUnique({
      where: { userId: user.id },
      include: {
        items: {
          include: {
            product: true,
          },
        },
      },
    });

    if (!cart) {
      throw new NotFoundException('Cart not found');
    }

    for (const item of cart.items) {
      await this.productService.updateStock(
        item.productId,
        item.quantity,
        'increase',
      );
    }

    await this.prisma.cartItem.deleteMany({
      where: { cartId: cart.id },
    });

    return { message: 'Cart cleared successfully' };
  }

  async getCartItemCount(user: User): Promise<number> {
    const cart = await this.prisma.cart.findUnique({
      where: { userId: user.id },
      include: {
        items: {
          where: {
            product: {
              isActive: true,
            },
          },
        },
      },
    });

    if (!cart) {
      return 0;
    }

    return cart.items.reduce((sum, item) => sum + item.quantity, 0);
  }
}
