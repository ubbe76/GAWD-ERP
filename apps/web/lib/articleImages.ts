import { API_URL, apiErrorFromBody } from "./api";

// Produktbilder (packages/shared article-images.ts — the web cannot import
// it): the pictures customers see in the web shop, the first is the main one.
export const ARTICLE_IMAGES_MAX = 20;
export const ARTICLE_IMAGE_ACCEPT = "image/jpeg,image/png,.jpg,.jpeg,.png";

export interface ArticleImage {
  id: string;
  articleId: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
}

const imagesPath = (articleId: string) => `/api/v1/articles/${articleId}/images`;

export const articleImagesPath = imagesPath;
export const articleImageHref = (articleId: string, imageId: string) => `${API_URL}${imagesPath(articleId)}/${imageId}`;

// Only a loose JPEG or PNG can become a product picture: a drawing revision's
// file is a drawing.
export const canBecomeImage = (file: { contentType: string; drawingRevisionId?: string | null }): boolean =>
  !file.drawingRevisionId && (file.contentType === "image/jpeg" || file.contentType === "image/png");

// The ids with one picture moved to another place.
export function moveImage(ids: readonly string[], id: string, to: number): string[] {
  const rest = ids.filter((other) => other !== id);
  rest.splice(to, 0, id);
  return rest;
}

// Multipart, so not through apiFetch. Answers with the article's whole list.
export async function uploadArticleImage(articleId: string, file: File): Promise<ArticleImage[]> {
  const body = new FormData();
  body.append("file", file);
  const res = await fetch(`${API_URL}${imagesPath(articleId)}`, { method: "POST", credentials: "include", body });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) throw apiErrorFromBody(res.status, payload, `Kunde inte ladda upp ${file.name}`);
  return payload as ArticleImage[];
}
