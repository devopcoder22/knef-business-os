import { IsOptional, IsString, IsNumberString, IsBoolean } from 'class-validator';
import { Transform } from 'class-transformer';

export class PublicProductsQueryDto {
  @IsOptional()
  @IsNumberString()
  page?: string;

  @IsOptional()
  @IsNumberString()
  limit?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  brandId?: string;

  @IsOptional()
  // Read the raw query string (obj[key]): the global ValidationPipe's implicit conversion has
  // already turned `value` into a boolean, and Boolean('false') === true.
  @Transform(({ obj, key }) => obj[key] === 'true' || obj[key] === true)
  @IsBoolean()
  inStock?: boolean;

  @IsOptional()
  @Transform(({ obj, key }) => obj[key] === 'true' || obj[key] === true)
  @IsBoolean()
  featured?: boolean;
}
