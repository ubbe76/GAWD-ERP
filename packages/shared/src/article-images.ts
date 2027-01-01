import { z } from "zod";

// Produktbilder on the article (0267): the pictures customers see, in order.
// The web has its own copy of the limit in lib/articleImages.ts.
export const ARTICLE_IMAGES_MAX = 20;

// PUT /articles/:id/images/order — every picture the article has, in the new
// order.
export const orderArticleImagesSchema = z.object({
  imageIds: z.array(z.string().uuid()).min(1).max(ARTICLE_IMAGES_MAX),
});

// POST /articles/:id/images/from-file — one of the article's loose files
// becomes a picture.
export const moveFileToImagesSchema = z.object({ fileId: z.string().uuid() });

// GET /article-images?articleIds=a,b — bounded because the ids travel in the
// URL.
export const ARTICLE_IMAGES_QUERY_MAX = 100;
export const articleImagesQuerySchema = z.object({
  articleIds: z
    .string()
    .transform((text) => [...new Set(text.split(",").filter(Boolean))])
    .pipe(z.array(z.string().uuid()).min(1).max(ARTICLE_IMAGES_QUERY_MAX)),
});
