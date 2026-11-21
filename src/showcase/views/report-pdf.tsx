/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/pdf */
import {
  createPdfPalette,
  createPdfPen,
  Divider,
  Heading,
  Image,
  Link,
  Note,
  PageNumber,
  Panel,
  Path,
  Row,
  Table,
  Text,
} from "@y-core/forge/render/pdf";
import type { PdfContent } from "@y-core/forge/render/pdf";

import type { Report, ReportArtwork, ReportSection } from "../model/types";
import type { ReportPdf } from "./types";

const TREND = [18, 30, 24, 40, 34, 46];
const TREND_HEIGHT = 48;
const TREND_STEP = 24;

function trendLine(): PdfContent {
  const pen = createPdfPen().move(0, TREND_HEIGHT - (TREND[0] ?? 0));
  TREND.slice(1).forEach((value, index) => pen.line((index + 1) * TREND_STEP, TREND_HEIGHT - value));
  return (
    <Path
      commands={pen.commands()}
      height={TREND_HEIGHT}
      stroke={[0.165, 0.333, 0.333]}
      weight={1.5}
      alt='A line rising from 18 to 46 over six samples'
    />
  );
}

function sectionOf(section: ReportSection, figures: PdfContent): PdfContent {
  return (
    <>
      <Heading>{section.heading}</Heading>
      {section.paragraphs.map((paragraph) => (
        <Note>{paragraph}</Note>
      ))}
      {figures}
      {section.subsections.map((sub) => (
        <>
          <Heading level={2}>{sub.heading}</Heading>
          {sub.paragraphs.map((paragraph) => (
            <Note>{paragraph}</Note>
          ))}
        </>
      ))}
    </>
  );
}

/** The showcase report as a tagged multi-page PDF, with the base-14 options it is rendered and audited under. @public */
export function reportPdf(report: Report, artwork: ReportArtwork): ReportPdf {
  const palette = createPdfPalette(report.inks);
  if (!palette.ok) throw new Error(`showcase report palette: ${palette.error.message}`);
  const figuresBySection: readonly PdfContent[] = [
    <>
      <Panel radius={{ topLeft: 8, bottomRight: 8 }} padding={12} fill={[0.941, 0.969, 0.969]} stroke={[0.6, 0.8, 0.8]}>
        <Text>{report.callout}</Text>
      </Panel>
      <Link to={{ uri: report.source.uri }}>
        <Text>{report.source.label}</Text>
      </Link>
    </>,
    <>
      <Row tracks={[1, 1]} gap={16}>
        <Image image={artwork.chart} alt='A bar chart of render time by renderer' width={160} />
        {trendLine()}
      </Row>
      <Table
        tracks={[2, 1, 1]}
        header={["Renderer", "Median", "Pages"].map((column) => (
          <Text>{column}</Text>
        ))}
        rows={report.figures.map((figure) => [<Text>{figure.renderer}</Text>, <Text>{figure.median}</Text>, <Text>{figure.pages}</Text>])}
      />
    </>,
  ];
  return {
    document: {
      title: report.title,
      letterhead: { ...report.issuer, mark: { ...artwork.mark, alt: `The ${report.issuer.name} mark` }, markWidth: 36 },
      header: (
        <>
          <Text size={8}>{`${report.issuer.name} · ${report.title}`}</Text>
          <Divider />
        </>
      ),
      footer: (
        <Row tracks={[1, { points: 24 }, { points: 14 }, { points: 14 }, { points: 14 }]}>
          <Text size={8}>{report.source.uri}</Text>
          <Text size={8}>Page</Text>
          <PageNumber size={8} />
          <Text size={8}>of</Text>
          <PageNumber total size={8} />
        </Row>
      ),
      content: report.sections.map((section, index) => sectionOf(section, figuresBySection[index])),
    },
    options: {
      metadata: "standard",
      tagged: true,
      lang: "en-GB",
      maxPages: 4,
      palette: palette.data,
      info: { title: report.title, author: report.issuer.name, subject: report.subject, keywords: report.keywords },
    },
  };
}
