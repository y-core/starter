/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import type { FC } from "@y-core/forge/render/jsx";
import { Alert } from "@y-core/forge/ui/core";

import { SIGNING } from "../model/showcase.content";
import type { SigningDemo } from "../model/types";
import { CatalogPanel } from "./catalog";

const FACTS_CLASS = "grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]";

const Fact: FC<{ label: string; value: string }> = ({ label, value }) => (
  <>
    <dt class='font-medium text-muted-foreground'>{label}</dt>
    <dd class='font-mono break-all text-foreground'>{value}</dd>
  </>
);

/** The signing page body: one panel per primitive, each showing its success and then its refusals. @public */
export const SigningDemoView: FC<{ data: SigningDemo }> = ({ data }) => {
  const { sealing, signing, pseudonym, webhook, webBotAuth } = data;
  return (
    <div class='mx-auto max-w-5xl min-w-0 flex-1 space-y-6 px-6 py-10 lg:px-10'>
      <h1 class='text-3xl font-bold text-balance text-foreground'>{SIGNING.title}</h1>
      <p class='text-sm text-muted-foreground'>{SIGNING.lede}</p>
      <CatalogPanel id='signing-sealing' title={SIGNING.sealing.title} description={SIGNING.sealing.description}>
        <dl class={FACTS_CLASS}>
          <Fact label={SIGNING.sealing.labels.sample} value={sealing.sample} />
          <Fact label={SIGNING.sealing.labels.keyId} value={sealing.keyId} />
          <Fact label={SIGNING.sealing.labels.sealedBytes} value={`${sealing.sealedBytes} bytes`} />
          <Fact label={SIGNING.sealing.labels.opened} value={sealing.opened} />
          <Fact label={SIGNING.sealing.labels.tampered} value={sealing.tampered} />
          <Fact label={SIGNING.sealing.labels.otherRow} value={sealing.otherRow} />
          <Fact label={SIGNING.sealing.labels.truncatedKeyId} value={sealing.truncatedKeyId ?? SIGNING.none} />
        </dl>
      </CatalogPanel>
      <CatalogPanel id='signing-values' title={SIGNING.signing.title} description={SIGNING.signing.description}>
        <dl class={FACTS_CLASS}>
          <Fact label={SIGNING.signing.labels.value} value={signing.value} />
          <Fact label={SIGNING.signing.labels.signature} value={signing.signature} />
          <Fact label={SIGNING.signing.labels.verified} value={signing.verified} />
          <Fact label={SIGNING.signing.labels.tampered} value={signing.tampered} />
        </dl>
      </CatalogPanel>
      <CatalogPanel id='signing-pseudonym' title={SIGNING.pseudonym.title} description={SIGNING.pseudonym.description}>
        <dl class={FACTS_CLASS}>
          <Fact label={SIGNING.pseudonym.labels.value} value={pseudonym.value} />
          <Fact label={SIGNING.pseudonym.labels.purpose} value={pseudonym.purpose} />
          <Fact label={SIGNING.pseudonym.labels.pseudonym} value={pseudonym.pseudonym} />
          <Fact label={SIGNING.pseudonym.labels.stable} value={SIGNING.pseudonym.stable[`${pseudonym.stable}`]} />
          <Fact label={SIGNING.pseudonym.labels.otherPurpose} value={pseudonym.otherPurpose} />
          <Fact label={SIGNING.pseudonym.labels.otherPseudonym} value={pseudonym.otherPseudonym} />
        </dl>
      </CatalogPanel>
      <CatalogPanel id='signing-webhook' title={SIGNING.webhook.title} description={SIGNING.webhook.description}>
        {webhook === null ? (
          <Alert tone='info'>
            <Alert.Title>{SIGNING.webhook.unset.title}</Alert.Title>
            <Alert.Description>{SIGNING.webhook.unset.description}</Alert.Description>
          </Alert>
        ) : (
          <dl class={FACTS_CLASS}>
            <Fact label={SIGNING.webhook.labels.id} value={webhook.headers["webhook-id"]} />
            <Fact label={SIGNING.webhook.labels.timestamp} value={webhook.headers["webhook-timestamp"]} />
            <Fact label={SIGNING.webhook.labels.signature} value={webhook.headers["webhook-signature"]} />
            <Fact label={SIGNING.webhook.labels.verified} value={webhook.verified} />
            <Fact label={SIGNING.webhook.labels.verifiedBody} value={webhook.verifiedBody ?? SIGNING.none} />
            <Fact label={SIGNING.webhook.labels.tamperedBody} value={webhook.tamperedBody} />
            <Fact label={SIGNING.webhook.labels.stale} value={webhook.stale} />
            <Fact label={SIGNING.webhook.labels.missingHeader} value={webhook.missingHeader} />
          </dl>
        )}
      </CatalogPanel>
      <CatalogPanel id='signing-web-bot-auth' title={SIGNING.webBotAuth.title} description={SIGNING.webBotAuth.description}>
        <dl class={FACTS_CLASS}>
          <Fact label={SIGNING.webBotAuth.labels.agent} value={webBotAuth.agent} />
          <Fact label={SIGNING.webBotAuth.labels.tolerances} value={`${webBotAuth.wideTolerance} s, ${webBotAuth.narrowTolerance} s`} />
          <Fact label={SIGNING.webBotAuth.labels.lateWide} value={webBotAuth.lateWide} />
          <Fact label={SIGNING.webBotAuth.labels.lateNarrow} value={webBotAuth.lateNarrow} />
          <Fact label={SIGNING.webBotAuth.labels.early} value={webBotAuth.early} />
          <Fact label={SIGNING.webBotAuth.labels.inverted} value={webBotAuth.inverted} />
        </dl>
      </CatalogPanel>
    </div>
  );
};
