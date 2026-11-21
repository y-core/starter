/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/pdf */
import {
  Box,
  Field,
  Heading,
  KeepTogether,
  Note,
  OptionGroup,
  PageBreak,
  PageNumber,
  Row,
  SignatureRow,
  Spacer,
  Stack,
  Text,
  TickList,
} from "@y-core/forge/render/pdf";

import type { Agreement } from "../model/types";
import type { AgreementPdf } from "./types";

/** The showcase agreement as a tagged PDF authored in JSX, with the base-14 options it is rendered and audited under. @public */
export function agreementPdf(agreement: Agreement): AgreementPdf {
  return {
    document: {
      title: agreement.title,
      footer: (
        <Row tracks={[1, { points: 24 }, { points: 14 }, { points: 14 }, { points: 14 }]}>
          <Text size={8}>{agreement.reference}</Text>
          <Text size={8}>Page</Text>
          <PageNumber size={8} />
          <Text size={8}>of</Text>
          <PageNumber total size={8} />
        </Row>
      ),
      content: (
        <>
          <Heading>Parties</Heading>
          <Field fields={agreement.parties} />
          <Stack gap={8}>
            {agreement.clauses.map((clause) => (
              <>
                <Heading level={2}>{clause.heading}</Heading>
                {clause.paragraphs.map((paragraph) => (
                  <Note>{paragraph}</Note>
                ))}
              </>
            ))}
          </Stack>
          <Box padding={12}>
            <Heading level={2}>Undertakings</Heading>
            <TickList items={agreement.undertakings} />
          </Box>
          <Spacer height={24} />
          {agreement.choices.map((choice) => (
            <OptionGroup label={choice.label} options={choice.options} />
          ))}
          <PageBreak />
          <KeepTogether gap={6}>
            <Heading>{agreement.schedule.heading}</Heading>
            {agreement.schedule.paragraphs.map((paragraph) => (
              <Note>{paragraph}</Note>
            ))}
            <SignatureRow cells={agreement.signatures} />
          </KeepTogether>
        </>
      ),
    },
    options: {
      metadata: "standard",
      tagged: true,
      lang: "en-GB",
      maxPages: 3,
      info: { title: agreement.title, author: agreement.author, subject: agreement.subject, keywords: agreement.keywords },
    },
  };
}
