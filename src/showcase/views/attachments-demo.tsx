/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import type { FC } from "@y-core/forge/render/jsx";
import { Link, Table } from "@y-core/forge/ui/core";

import { formatEuro } from "../model/invoice";
import { SHOWCASE_PATHS } from "../model/paths";
import { PDF_ATTACHMENTS } from "../model/showcase.content";
import type { AttachedInvoice } from "../model/types";
import { CatalogPanel } from "./catalog";

const FACTS_CLASS = "grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]";

const Facts: FC<{ facts: readonly (readonly [string, string])[] }> = ({ facts }) => (
  <dl class={FACTS_CLASS}>
    {facts.map(([term, detail]) => (
      <>
        <dt class='font-medium text-muted-foreground'>{term}</dt>
        <dd class='text-foreground'>{detail}</dd>
      </>
    ))}
  </dl>
);

/** The attachments page body: the file read back out of the invoice PDF, then the invoice its JSON carries. @public */
export const AttachmentsDemo: FC<{ data: AttachedInvoice }> = ({ data: { file, invoice } }) => {
  const { file: fileCopy, invoice: invoiceCopy } = PDF_ATTACHMENTS;
  return (
    <div class='mx-auto max-w-5xl min-w-0 flex-1 space-y-6 px-6 py-10 lg:px-10'>
      <h1 class='text-3xl font-bold text-balance text-foreground'>{PDF_ATTACHMENTS.title}</h1>
      <p class='text-sm text-muted-foreground'>{PDF_ATTACHMENTS.lede}</p>
      <Link href={SHOWCASE_PATHS.pdfAttachmentsDownload}>{PDF_ATTACHMENTS.download}</Link>
      <CatalogPanel id='attached-file' title={fileCopy.title} description={fileCopy.description}>
        <Facts
          facts={[
            [fileCopy.labels.name, file.name],
            [fileCopy.labels.mime, file.mime],
            [fileCopy.labels.relationship, file.relationship],
            [fileCopy.labels.modified, file.modified.toISOString()],
            [fileCopy.labels.size, `${file.size} bytes`],
          ]}
        />
      </CatalogPanel>
      <CatalogPanel id='attached-invoice' title={invoiceCopy.title} description={invoiceCopy.description}>
        <Facts
          facts={[
            [invoiceCopy.labels.number, invoice.number],
            [invoiceCopy.labels.billedTo, invoice.billedTo],
            [invoiceCopy.labels.issuedOn, invoice.issuedOn],
            [invoiceCopy.labels.total, formatEuro(invoice.totalCents)],
          ]}
        />
        <Table label={invoiceCopy.table} size='sm'>
          <Table.Header>
            <Table.Row>
              <Table.Head>{invoiceCopy.columns.item}</Table.Head>
              <Table.Head>{invoiceCopy.columns.quantity}</Table.Head>
              <Table.Head>{invoiceCopy.columns.unit}</Table.Head>
              <Table.Head>{invoiceCopy.columns.amount}</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {invoice.lines.map((line) => (
              <Table.Row key={line.description}>
                <Table.Cell>{line.description}</Table.Cell>
                <Table.Cell>{String(line.quantity)}</Table.Cell>
                <Table.Cell>{formatEuro(line.unitCents)}</Table.Cell>
                <Table.Cell>{formatEuro(line.amountCents)}</Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
      </CatalogPanel>
    </div>
  );
};
