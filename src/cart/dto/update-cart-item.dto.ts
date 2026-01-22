import { IsPositive, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateCartItemDto {
  @Type(() => Number)
  @IsPositive()
  @Min(1)
  quantity!: number;
}
