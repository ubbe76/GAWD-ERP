import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { articleFiles, articleImages, articles, type Db, type Tx } from "@navet/db";

// Produktbilder (0267). Every writer locks the article first, so two uploads
// at once never get the same place and a reorder never misses a new picture.
// Listings never select `data` (article.md, Artikelfiler).

const meta = {
  id: articleImages.id,
  articleId: articleImages.articleId,
  filename: articleImages.filename,
  contentType: articleImages.contentType,
  sizeBytes: articleImages.sizeBytes,
  createdAt: articleImages.createdAt,
};

export interface NewArticleImage {
  filename: string;
  contentType: string;
  data: Buffer;
}

const nextPosition = (articleId: string) =>
  sql<number>`(SELECT coalesce(max(position), -1) + 1 FROM article_images WHERE article_id = ${articleId})`;

export function createArticleImagesRepository(db: Db) {
  const list = (articleIds: readonly string[], dbc: Db | Tx = db) =>
    dbc
      .select(meta)
      .from(articleImages)
      .where(inArray(articleImages.articleId, [...articleIds]))
      .orderBy(asc(articleImages.articleId), asc(articleImages.position), asc(articleImages.createdAt), asc(articleImages.id));

  // null = the article does not exist.
  const withArticle = <T>(articleId: string, work: (tx: Tx) => Promise<T>): Promise<T | null> =>
    db.transaction(async (tx) => {
      const [article] = await tx.select({ id: articles.id }).from(articles).where(eq(articles.id, articleId)).for("no key update");
      return article ? work(tx) : null;
    });

  return {
    list,

    async articleExists(articleId: string) {
      const [article] = await db.select({ id: articles.id }).from(articles).where(eq(articles.id, articleId));
      return Boolean(article);
    },

    async find(articleId: string, imageId: string) {
      const [row] = await db
        .select()
        .from(articleImages)
        .where(and(eq(articleImages.id, imageId), eq(articleImages.articleId, articleId)));
      return row ?? null;
    },

    add: (articleId: string, image: NewArticleImage, max: number) =>
      withArticle(articleId, async (tx) => {
        if ((await list([articleId], tx)).length >= max) return "full" as const;
        await tx
          .insert(articleImages)
          .values({ articleId, ...image, sizeBytes: image.data.length, position: nextPosition(articleId) });
        return list([articleId], tx);
      }),

    // "changed" = the ids are not exactly the pictures the article has.
    setOrder: (articleId: string, imageIds: readonly string[]) =>
      withArticle(articleId, async (tx) => {
        const current = new Set((await list([articleId], tx)).map((image) => image.id));
        const wanted = new Set(imageIds);
        if (wanted.size !== imageIds.length || wanted.size !== current.size || imageIds.some((id) => !current.has(id))) {
          return "changed" as const;
        }
        for (const [position, id] of imageIds.entries()) {
          await tx.update(articleImages).set({ position }).where(eq(articleImages.id, id));
        }
        return list([articleId], tx);
      }),

    remove: (articleId: string, imageId: string) =>
      withArticle(articleId, async (tx) => {
        const [row] = await tx
          .delete(articleImages)
          .where(and(eq(articleImages.id, imageId), eq(articleImages.articleId, articleId)))
          .returning({ id: articleImages.id });
        return row ? list([articleId], tx) : ("missing" as const);
      }),

    // A loose file becomes a picture. The bytes never leave the database:
    // only the first few are read, and imageType says what they are.
    moveFile: (articleId: string, fileId: string, max: number, imageType: (start: Buffer) => string | null) =>
      withArticle(articleId, async (tx) => {
        const [file] = await tx
          .select({
            drawingRevisionId: articleFiles.drawingRevisionId,
            contentType: articleFiles.contentType,
            start: sql<Buffer>`substring(${articleFiles.data} from 1 for 16)`,
          })
          .from(articleFiles)
          .where(and(eq(articleFiles.id, fileId), eq(articleFiles.articleId, articleId)))
          .for("update");
        if (!file) return { kind: "missing" as const };
        if (file.drawingRevisionId !== null) return { kind: "drawing" as const };
        const contentType = imageType(file.start);
        if (!contentType) return { kind: "type" as const, contentType: file.contentType };
        if ((await list([articleId], tx)).length >= max) return { kind: "full" as const };
        await tx.execute(sql`
          INSERT INTO article_images (article_id, filename, content_type, size_bytes, data, position)
          SELECT article_id, filename, ${contentType}, size_bytes, data, ${nextPosition(articleId)}
          FROM article_files WHERE id = ${fileId}`);
        await tx.delete(articleFiles).where(eq(articleFiles.id, fileId));
        return { kind: "moved" as const, images: await list([articleId], tx) };
      }),
  };
}

export type ArticleImagesRepository = ReturnType<typeof createArticleImagesRepository>;
