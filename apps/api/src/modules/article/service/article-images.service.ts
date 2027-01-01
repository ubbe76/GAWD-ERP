import { ARTICLE_IMAGES_MAX } from "@navet/shared";
import type { ArticleImagesRepository } from "../repository/article-images.js";
import { ArticleFileNotFoundError, ArticleNotFoundError, DrawingFileNotLooseError } from "./article.service.js";

export class ArticleImageNotFoundError extends Error {
  constructor(id: string) {
    super(`Article image ${id} not found`);
    this.name = "ArticleImageNotFoundError";
  }
}

export class ArticleImageTypeError extends Error {
  constructor(contentType: string) {
    super(`Unsupported image type "${contentType}" — only JPEG and PNG are allowed`);
    this.name = "ArticleImageTypeError";
  }
}

export class ArticleImagesTooManyError extends Error {
  constructor() {
    super(`An article can have at most ${ARTICLE_IMAGES_MAX} images`);
    this.name = "ArticleImagesTooManyError";
  }
}

// Someone else added or removed a picture while this user arranged them.
export class ArticleImagesChangedError extends Error {
  constructor() {
    super("The article's images have changed — reload and try again");
    this.name = "ArticleImagesChangedError";
  }
}

const SIGNATURES: [string, Buffer][] = [
  ["image/jpeg", Buffer.from([0xff, 0xd8, 0xff])],
  ["image/png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
];

// What the file really is. Its name and the type the browser sends can say
// anything (a HEIC renamed to .jpg), and the shop can only read these two.
export function imageTypeOf(start: Buffer): string | null {
  return SIGNATURES.find(([, signature]) => start.subarray(0, signature.length).equals(signature))?.[0] ?? null;
}

export function createArticleImagesService(repo: ArticleImagesRepository) {
  // The repository's null (no such article) and "full" as errors.
  function checked<T>(articleId: string, result: T | "full" | null): T {
    if (result === null) throw new ArticleNotFoundError(articleId);
    if (result === "full") throw new ArticleImagesTooManyError();
    return result as T;
  }

  return {
    async list(articleId: string) {
      if (!(await repo.articleExists(articleId))) throw new ArticleNotFoundError(articleId);
      return repo.list([articleId]);
    },

    // Several articles at once, for the web shop's tillägg. An article
    // without pictures (or an unknown id) simply has no rows.
    listMany: (articleIds: readonly string[]) => repo.list(articleIds),

    async download(articleId: string, imageId: string) {
      const image = await repo.find(articleId, imageId);
      if (!image) throw new ArticleImageNotFoundError(imageId);
      return image;
    },

    async add(articleId: string, file: { filename: string; contentType: string; data: Buffer }) {
      const contentType = imageTypeOf(file.data);
      if (!contentType) throw new ArticleImageTypeError(file.contentType);
      return checked(articleId, await repo.add(articleId, { filename: file.filename, contentType, data: file.data }, ARTICLE_IMAGES_MAX));
    },

    async setOrder(articleId: string, imageIds: readonly string[]) {
      const images = checked(articleId, await repo.setOrder(articleId, imageIds));
      if (images === "changed") throw new ArticleImagesChangedError();
      return images;
    },

    async remove(articleId: string, imageId: string) {
      const images = checked(articleId, await repo.remove(articleId, imageId));
      if (images === "missing") throw new ArticleImageNotFoundError(imageId);
      return images;
    },

    async moveFile(articleId: string, fileId: string) {
      const result = checked(articleId, await repo.moveFile(articleId, fileId, ARTICLE_IMAGES_MAX, imageTypeOf));
      if (result.kind === "missing") throw new ArticleFileNotFoundError(fileId);
      if (result.kind === "drawing") throw new DrawingFileNotLooseError(fileId);
      if (result.kind === "type") throw new ArticleImageTypeError(result.contentType);
      if (result.kind === "full") throw new ArticleImagesTooManyError();
      return result.images;
    },
  };
}

export type ArticleImagesService = ReturnType<typeof createArticleImagesService>;
