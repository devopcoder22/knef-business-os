import { ValidationPipe } from '@nestjs/common';
import { PublicProductsQueryDto } from './public-products-query.dto';
import { ListProductsDto } from '../../products/dto/list-products.dto';

// Same options as the global pipe in main.ts — implicit conversion turns 'false' into true
// before @Transform runs, which is what broke these filters.
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});

const parse = <T>(metatype: new () => T, query: Record<string, string>) =>
  pipe.transform(query, { type: 'query', metatype }) as Promise<T>;

describe('boolean query parameters', () => {
  it('storefront: featured=true and inStock=true are true', async () => {
    const q = await parse(PublicProductsQueryDto, { featured: 'true', inStock: 'true' });
    expect(q.featured).toBe(true);
    expect(q.inStock).toBe(true);
  });

  it('storefront: featured=false and inStock=false are false', async () => {
    const q = await parse(PublicProductsQueryDto, { featured: 'false', inStock: 'false' });
    expect(q.featured).toBe(false);
    expect(q.inStock).toBe(false);
  });

  it('admin list: featured=false means "not featured", not true', async () => {
    expect((await parse(ListProductsDto, { featured: 'false' })).featured).toBe(false);
    expect((await parse(ListProductsDto, { featured: 'true' })).featured).toBe(true);
    expect((await parse(ListProductsDto, {})).featured).toBeUndefined();
  });
});
