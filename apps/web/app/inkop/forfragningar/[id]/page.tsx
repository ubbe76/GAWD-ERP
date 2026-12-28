import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { AppShell } from "../../../../components/AppShell";
import { SplitView } from "../../../../components/split/SplitView";
import { InquiryDetail } from "../../../../components/purchase/InquiryDetail";
import { DocumentPreview } from "../../../../components/documents/DocumentPreview";
import { MailSection } from "../../../../components/mail/MailSection";
import { documentLanguageOf } from "../../../../lib/documentLanguage";
import { apiGet } from "../../../../lib/api";
import { getDefaultRecipient, getDocumentDrafts, getDocumentEmails } from "../../../../lib/mail";
import type { Inquiry, InquiryRow, RegisterEntry, Supplier } from "../../../../lib/types";
import { HelpLink } from "../../../../components/ui/HelpLink";

export default async function InquiryDetailPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const cookieHeader = (await headers()).get("cookie") ?? undefined;

  const inquiry = await apiGet<Inquiry>(`/api/v1/inquiries/${params.id}`, cookieHeader).catch(() => null);
  if (!inquiry) notFound();

  const [rows, emails, drafts, supplier, deliveryTerms, paymentTerms, carriers] = await Promise.all([
    apiGet<InquiryRow[]>(`/api/v1/inquiries/${params.id}/rows`, cookieHeader),
    getDocumentEmails(inquiry.id, cookieHeader),
    getDocumentDrafts(inquiry.id, cookieHeader),
    apiGet<Supplier>(`/api/v1/suppliers/${inquiry.supplierId}`, cookieHeader).catch(() => null),
    apiGet<RegisterEntry[]>("/api/v1/delivery-terms", cookieHeader),
    apiGet<RegisterEntry[]>("/api/v1/payment-terms", cookieHeader),
    apiGet<RegisterEntry[]>("/api/v1/carriers", cookieHeader),
  ]);
  const defaultTo = await getDefaultRecipient("suppliers", inquiry.supplierId, supplier?.email ?? null, cookieHeader);
  const mailable = inquiry.status !== "ordered" && inquiry.status !== "cancelled";

  return (
    <AppShell>
      {/* Lista och kort: the function's narrow list beside the card. */}
      <SplitView list="/inkop/forfragningar" selectedId={params.id} renderedAt={Date.now()}>
        <InquiryDetail
          inquiry={inquiry}
          rows={rows}
          registers={{ deliveryTerms, paymentTerms, carriers }}
          pageTitle={`Förfrågan ${inquiry.inquiryNumber}`}
          drafts={drafts}
          help={<HelpLink chapter="inkop" anchor="forfragningar-prisforfragan" label="Hjälp om förfrågningar" />}
          tabs={[
            {
              key: "forhandsvisning",
              label: "Förhandsvisning",
              node: (
                <DocumentPreview
                  href={`/api/v1/inquiries/${inquiry.id}/pdf`}
                  title={`förfrågan ${inquiry.inquiryNumber}`}
                  version={String(Date.now())}
                />
              ),
            },
            {
              key: "dokument",
              label: "Dokument",
              node: (
        <MailSection
          documentLanguage={documentLanguageOf(inquiry.supplierLanguage)}
          emails={emails}
          defaultTo={defaultTo}
          sendButtons={
            mailable
              ? [
                  {
                    label: "Skicka via e-post",
                    modalTitle: `Skicka ${inquiry.inquiryNumber} via e-post`,
                    endpoint: `/api/v1/inquiries/${inquiry.id}/send-email`,
                    draft: { document: "inquiry", documentId: inquiry.id },
                    filesHref: `/api/v1/inquiries/${inquiry.id}/document-files`,
                    ccSupplierId: inquiry.supplierId,
                    mail: {
                      kind: "inquiry",
                      language: documentLanguageOf(inquiry.supplierLanguage),
                      values: {
                        number: inquiry.inquiryNumber,
                        supplier: inquiry.supplierName,
                        deliveryDate: inquiry.expectedDeliveryDate,
                      },
                    },
                  },
                ]
              : []
          }
          pdfLinks={[
            {
              label: "Ladda ner PDF",
              href: `/api/v1/inquiries/${inquiry.id}/pdf`,
              files: {
                href: `/api/v1/inquiries/${inquiry.id}/document-files`,
                title: `Filer till ${inquiry.inquiryNumber}`,
                version: rows.map((r) => r.articleId).join(),
              },
            },
          ]}
        />
              ),
            },
          ]}
        />
      </SplitView>
    </AppShell>
  );
}
