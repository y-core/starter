/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { Button, Card, FileInput, Form, FormField, Turnstile } from "@y-core/forge/ui/core";

import { UPLOAD_ACCEPT } from "../model/schema";
import type { UploadPageData, UploadsContent } from "../model/types";
import { uploadsRouteMap } from "../routes";

/** What the upload page renders against: its copy and the per-request form data. @public */
export interface UploadPageProps {
  content: UploadsContent;
  data: UploadPageData;
}

/** The upload page: one file form posting to the upload route, and the region its result lands in. @public */
export function UploadPage({ content, data }: UploadPageProps) {
  return (
    <main id='main-content' class='mx-auto flex w-full max-w-xl flex-col gap-8 px-6 py-16'>
      <div>
        <h1 class='font-serif text-4xl text-balance text-foreground'>{content.heading}</h1>
        <p class='mt-4 text-lg leading-8 text-muted-foreground'>{content.intro}</p>
      </div>
      <Card class='p-8'>
        <Form
          data-ref='upload-form'
          class='space-y-5'
          hx-post={uploadsRouteMap.submit.href()}
          hx-target='#upload-result'
          hx-swap='innerHTML'
          enctype='multipart/form-data'
          csrfToken={data.csrfToken}>
          <FormField name='file'>
            <FormField.Label name='file'>File</FormField.Label>
            <FileInput field={{ name: "file" }} accept={UPLOAD_ACCEPT} required={true} />
            <FormField.Error />
          </FormField>
          <p class='text-sm text-muted-foreground'>{content.limits}</p>
          <Button type='submit'>Upload</Button>
          {data.turnstileSiteKey && <Turnstile siteKey={data.turnstileSiteKey} size='normal' />}
        </Form>
        <div id='upload-result' class='mt-4'></div>
      </Card>
    </main>
  );
}
