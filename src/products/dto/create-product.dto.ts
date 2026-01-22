import {
  IsString,
  IsNotEmpty,
  IsUrl,
  IsOptional,
  IsPositive,
  MaxLength,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

export const trimString = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

export class CreateProductDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  @trimString()
  name!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  @trimString()
  description!: string;

  @Type(() => Number)
  @IsPositive({ message: 'Price must be a positive number' })
  price!: number;

  @IsOptional()
  @IsUrl({}, { message: 'Please provide a valid image URL' })
  imageUrl?: string;

  @Type(() => Number)
  @IsPositive({ message: 'Stock quantity must be a positive number' })
  stockQuantity!: number;
}
