import { IsString, IsNotEmpty, IsPositive, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class AddToCartDto {
  @IsString()
  @IsNotEmpty()
  productId!: string;

  @Type(() => Number)
  @IsPositive()
  @Min(1)
  quantity: number = 1;
}
