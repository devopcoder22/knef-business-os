import { toLibpqUrl } from './backup.service';

describe('toLibpqUrl', () => {
  it('removes Prisma-only query parameters that pg_dump rejects', () => {
    expect(
      toLibpqUrl('postgresql://u:p@db.example.com:5432/postgres?connection_limit=4&pgbouncer=true&pool_timeout=10'),
    ).toBe('postgresql://u:p@db.example.com:5432/postgres');
  });

  it('keeps libpq parameters such as sslmode', () => {
    expect(toLibpqUrl('postgresql://u:p@h:5432/db?sslmode=require&connection_limit=4')).toBe(
      'postgresql://u:p@h:5432/db?sslmode=require',
    );
  });

  it('leaves a URL-encoded password intact', () => {
    expect(toLibpqUrl('postgresql://postgres.ref:p%40ss%23w0rd@h:5432/postgres?connection_limit=4')).toBe(
      'postgresql://postgres.ref:p%40ss%23w0rd@h:5432/postgres',
    );
  });
});
