import { articleImagesQuerySchema, moveFileToImagesSchema, orderArticleImagesSchema } from "@navet/shared";
import type { FastifyInstance, FastifyReply } from "fastify";
import { OVERVIEW_READ } from "../../auth/middleware/access-rules.js";
import { contentDisposition } from "../../system/service/content-disposition.js";
import { errorBody } from "../../system/service/error-body.js";
import { ArticleFileNotFoundError, ArticleNotFoundError, DrawingFileNotLooseError, MAX_FILE_BYTES } from "../service/article.service.js";
import {
  ArticleImageNotFoundError,
  ArticleImagesChangedError,
  ArticleImagesTooManyError,
  ArticleImageTypeError,
  type ArticleImagesService,
} from "../service/article-images.service.js";

function imageError(err: unknown, reply: FastifyReply) {
  if (err instanceof ArticleNotFoundError || err instanceof ArticleImageNotFoundError || err instanceof ArticleFileNotFoundError) {
    return reply.code(404).send(errorBody(err));
  }
  if (err instanceof ArticleImageTypeError || err instanceof ArticleImagesTooManyError) return reply.code(400).send(errorBody(err));
  if (err instanceof ArticleImagesChangedError || err instanceof DrawingFileNotLooseError) return reply.code(409).send(errorBody(err));
  throw err;
}

// Produktbilder on the article. Every write answers with the article's whole
// list, in order.
export async function articleImagesRoutes(app: FastifyInstance, opts: { service: ArticleImagesService }) {
  const { service } = opts;
  type Article = { Params: { id: string } };
  type Image = { Params: { id: string; imageId: string } };

  // Several articles in one read: the web shop's tillägg compares the ids with
  // what the shop has, every few minutes.
  app.get("/article-images", { config: { access: OVERVIEW_READ } }, async (req) =>
    service.listMany(articleImagesQuerySchema.parse(req.query).articleIds)
  );

  app.get<Article>("/articles/:id/images", { config: { access: OVERVIEW_READ } }, async (req, reply) => {
    try {
      return await service.list(req.params.id);
    } catch (err) {
      return imageError(err, reply);
    }
  });

  app.get<Image>("/articles/:id/images/:imageId", { config: { access: OVERVIEW_READ } }, async (req, reply) => {
    try {
      const image = await service.download(req.params.id, req.params.imageId);
      reply.header("Content-Type", image.contentType);
      reply.header("Content-Disposition", contentDisposition(image.filename, "inline"));
      // An id's bytes never change, and the card shows them every time the tab
      // is opened.
      reply.header("Cache-Control", "private, max-age=86400");
      return reply.send(image.data);
    } catch (err) {
      return imageError(err, reply);
    }
  });

  app.post<Article>("/articles/:id/images", async (req, reply) => {
    const file = await req.file({ limits: { fileSize: MAX_FILE_BYTES } });
    if (!file) return reply.code(400).send({ error: "No file provided" });
    const data = await file.toBuffer();
    if (file.file.truncated) return reply.code(400).send({ error: "Bilden är för stor. Den får vara högst 20 MB." });
    try {
      return reply.code(201).send(await service.add(req.params.id, { filename: file.filename, contentType: file.mimetype, data }));
    } catch (err) {
      return imageError(err, reply);
    }
  });

  app.post<Article>("/articles/:id/images/from-file", async (req, reply) => {
    const { fileId } = moveFileToImagesSchema.parse(req.body);
    try {
      return await service.moveFile(req.params.id, fileId);
    } catch (err) {
      return imageError(err, reply);
    }
  });

  app.put<Article>("/articles/:id/images/order", async (req, reply) => {
    const { imageIds } = orderArticleImagesSchema.parse(req.body);
    try {
      return await service.setOrder(req.params.id, imageIds);
    } catch (err) {
      return imageError(err, reply);
    }
  });

  app.delete<Image>("/articles/:id/images/:imageId", async (req, reply) => {
    try {
      return await service.remove(req.params.id, req.params.imageId);
    } catch (err) {
      return imageError(err, reply);
    }
  });
}
