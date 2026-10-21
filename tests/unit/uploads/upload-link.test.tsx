/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { describe, expect, it } from "bun:test";

import { render } from "@y-core/forge/testing";

import { UploadLink } from "../../../src/uploads/views/upload-link";

const SUCCESS_ALERT_CLASS =
  "relative grid gap-1.5 rounded-box border-field py-3 ps-4 pe-4 text-sm [--tone:var(--color-success)] [--tone-fg:var(--color-success-foreground)] [--tone-text:var(--color-success-text)] [--tone-soft:var(--color-status-success-subtle)] [--tone-soft-fg:var(--color-status-success-subtle-foreground)] [--tone-soft-border:var(--color-status-success-border)] border-(--tone-soft-border) bg-(--tone-soft) text-(--tone-soft-fg) [--focus-ring:var(--color-ring)] hover:bg-[color-mix(in_oklab,var(--tone-soft),var(--tone)_8%)]";

const PRIMARY_LINK_CLASS =
  "[--tone:var(--color-primary)] [--tone-fg:var(--color-primary-foreground)] [--tone-text:var(--color-primary-text)] [--tone-soft:var(--color-primary-soft)] [--tone-soft-fg:var(--color-primary-soft-foreground)] [--tone-soft-border:var(--color-primary-soft-border)] rounded-sm text-(--tone-text) focus-ring-outset underline underline-offset-4";

describe("UploadLink", () => {
  it("renders a success alert linking to the download, entity-encoding the signed query", async () => {
    const html = await render(
      <UploadLink href='https://example.com/uploads/file?key=0b1c.png&exp=1700000900&kid=k1&sig=abc' name='0b1c.png' minutes={15} />,
    );

    expect(html).toBe(
      `<div data-slot="alert" data-tone="success" data-appearance="soft" class="${SUCCESS_ALERT_CLASS}" data-success>` +
        `<p><a data-slot="link" data-tone="primary" data-decoration="underline" class="${PRIMARY_LINK_CLASS}" href="https://example.com/uploads/file?key=0b1c.png&amp;exp=1700000900&amp;kid=k1&amp;sig=abc" download>0b1c.png</a> is ready; this link expires in 15 minutes.</p></div>`,
    );
  });

  it("escapes a name carrying markup rather than rendering it", async () => {
    const html = await render(<UploadLink href='https://example.com/uploads/file' name='<b>x</b>' minutes={15} />);

    expect(html).toBe(
      `<div data-slot="alert" data-tone="success" data-appearance="soft" class="${SUCCESS_ALERT_CLASS}" data-success>` +
        `<p><a data-slot="link" data-tone="primary" data-decoration="underline" class="${PRIMARY_LINK_CLASS}" href="https://example.com/uploads/file" download>&lt;b&gt;x&lt;/b&gt;</a> is ready; this link expires in 15 minutes.</p></div>`,
    );
  });
});
