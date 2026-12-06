import type { PrismaService } from '../services/prisma.service';

/**
 * Returns the given category ID plus the IDs of all its sub-categories (any depth),
 * so filtering by a parent category also matches products filed under its children.
 */
export async function categoryWithDescendantIds(
  prisma: PrismaService,
  organizationId: string,
  categoryId: string,
): Promise<string[]> {
  const categories = await prisma.category.findMany({
    where: { organizationId },
    select: { id: true, parentId: true },
  });

  const childrenByParent = new Map<string, string[]>();
  for (const c of categories) {
    if (!c.parentId) continue;
    const list = childrenByParent.get(c.parentId) ?? [];
    list.push(c.id);
    childrenByParent.set(c.parentId, list);
  }

  const ids = new Set<string>([categoryId]);
  const queue = [categoryId];
  while (queue.length > 0) {
    const current = queue.shift() as string;
    for (const child of childrenByParent.get(current) ?? []) {
      if (!ids.has(child)) {
        ids.add(child);
        queue.push(child);
      }
    }
  }
  return [...ids];
}
