/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import type { FC } from "@y-core/forge/render/jsx";
import { Alert, Badge, Card, EmptyState, Table } from "@y-core/forge/ui/core";

import type { BackupEntry, BackupsContent, BackupsPageData } from "../model/types";

interface BackupsViewProps {
  readonly content: BackupsContent;
  readonly data: BackupsPageData;
}

const BackupRow: FC<{ content: BackupsContent; backup: BackupEntry }> = ({ content, backup }) => (
  <Table.Row data-ref='backup-row'>
    <Table.Cell>
      <time datetime={backup.takenAt} class='tabular-nums'>
        {backup.takenAt}
      </time>
    </Table.Cell>
    <Table.Cell class='tabular-nums'>{`${backup.size} bytes`}</Table.Cell>
    <Table.Cell>
      {backup.pullCommand === null ? (
        <Badge tone='warning' data-ref='backup-status'>
          {content.incomplete}
        </Badge>
      ) : (
        <Badge tone='success' data-ref='backup-status'>
          {content.complete}
        </Badge>
      )}
    </Table.Cell>
    <Table.Cell>
      {backup.pullCommand === null ? (
        <span class='text-sm text-muted-foreground' data-ref='backup-incomplete'>
          {content.incompleteNote}
        </span>
      ) : (
        <code class='text-sm break-all' data-ref='backup-pull'>
          {backup.pullCommand}
        </code>
      )}
    </Table.Cell>
  </Table.Row>
);

export const BackupsView: FC<BackupsViewProps> = ({ content, data }) => (
  <Card class='w-full'>
    <Card.Header>
      <Card.Title>
        <h1 class='text-xl'>{content.title}</h1>
      </Card.Title>
      <Card.Description>{content.description}</Card.Description>
    </Card.Header>
    <Card.Content>
      {data.failed ? (
        <Alert tone='destructive'>
          <Alert.Title>{content.failed.title}</Alert.Title>
          <Alert.Description>{content.failed.description}</Alert.Description>
        </Alert>
      ) : data.backups.length === 0 ? (
        <EmptyState>
          <EmptyState.Description data-ref='backups-empty'>{content.empty}</EmptyState.Description>
        </EmptyState>
      ) : (
        <Table label={content.table} size='sm'>
          <Table.Header>
            <Table.Row>
              <Table.Head>{content.columns.takenAt}</Table.Head>
              <Table.Head>{content.columns.size}</Table.Head>
              <Table.Head>{content.columns.status}</Table.Head>
              <Table.Head>{content.columns.copy}</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {data.backups.map((backup) => (
              <BackupRow key={backup.key} content={content} backup={backup} />
            ))}
          </Table.Body>
        </Table>
      )}
    </Card.Content>
  </Card>
);
