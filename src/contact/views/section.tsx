/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { CoreIcon } from "@assets";
import { Button, Card, Form, FormField, Input, Spinner, Textarea, Turnstile } from "@y-core/forge/ui/core";

import { CONTACT_TURNSTILE_ACTION } from "../model/schema";
import type { ContactContent } from "../model/types";

/** What the contact section renders against: its copy, and the per-request token and widget key. @public */
export interface ContactSectionProps {
  content: ContactContent;
  csrfToken: string;
  turnstileSiteKey: string;
  submitHref: string;
}

/** The enquiry section the contact slice contributes to the home page. @public */
export function ContactSection({ content, csrfToken, turnstileSiteKey, submitHref }: ContactSectionProps) {
  return (
    <section id='contact' class='px-6 py-20 lg:px-10'>
      <div class='mx-auto max-w-7xl'>
        <div class='grid items-start gap-12 lg:grid-cols-2'>
          <div class='space-y-8'>
            <div>
              <h2 class='font-serif text-4xl text-balance text-foreground'>{content.heading}</h2>
              <p class='mt-4 text-lg leading-8 text-muted-foreground'>{content.intro}</p>
              <p class='mt-3 text-sm text-primary'>{content.trust}</p>
            </div>
            <div class='space-y-4'>
              {content.contacts.map((person) => (
                <div key={person.name} class='flex flex-col gap-2'>
                  <div class='flex items-center gap-x-3'>
                    <CoreIcon name='phone' class='h-5 w-5 shrink-0 text-primary' />
                    <span class='text-foreground'>{person.phone}</span>
                  </div>
                  <div class='flex min-w-0 items-center gap-x-3'>
                    <CoreIcon name='mail' class='h-5 w-5 shrink-0 text-primary' />
                    <span class='min-w-0 wrap-break-word text-foreground'>{person.email}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Card class='p-8'>
            <Form
              data-ref='contact-form'
              class='space-y-5'
              hx-post={submitHref}
              hx-target='#contact-result'
              hx-swap='innerHTML'
              hx-disable="find [data-ref='contact-submit']"
              hx-indicator='#form-spinner'
              novalidate={true}
              csrfToken={csrfToken}>
              <FormField>
                <FormField.Label name='name'>
                  Name{" "}
                  <span class='text-primary' aria-hidden='true'>
                    *
                  </span>
                </FormField.Label>
                <Input field={{ name: "name" }} type='text' autocomplete='name' placeholder='Jane Example' required={true} />
                <FormField.Error />
              </FormField>
              <FormField>
                <FormField.Label name='email'>
                  Email{" "}
                  <span class='text-primary' aria-hidden='true'>
                    *
                  </span>
                </FormField.Label>
                <Input field={{ name: "email" }} type='email' autocomplete='email' placeholder='jane@example.com' required={true} />
                <FormField.Error />
              </FormField>
              <FormField>
                <FormField.Label name='phone'>
                  Contact Number <span class='text-xs font-normal text-muted-foreground'>(optional)</span>
                </FormField.Label>
                <Input field={{ name: "phone" }} type='tel' autocomplete='tel' placeholder='+1 555 012 3456' />
                <FormField.Error />
              </FormField>
              <FormField>
                <FormField.Label name='message'>
                  Message{" "}
                  <span class='text-primary' aria-hidden='true'>
                    *
                  </span>
                </FormField.Label>
                <Textarea field={{ name: "message" }} placeholder='Tell us about your project.' required={true} class='min-h-36' />
                <FormField.Error />
              </FormField>
              <div class='flex flex-col items-center gap-4 lg:items-start'>
                <Button data-ref='contact-submit' type='submit' size='lg'>
                  Send Message
                  {/* The indicator is CSS-driven by htmx, so it stays a wrapped `Spinner` rather
                        than `Button`'s `loading` prop — a server-render-time boolean. */}
                  <span id='form-spinner' class='htmx-indicator' aria-hidden='true'>
                    <Spinner icon={CoreIcon} size='sm' />
                  </span>
                </Button>
                {/* Inside the `<form>` so the token input Turnstile injects is submitted with it, and
                      carrying no `cf-turnstile` class, because `mountTurnstile()` owns the render. */}
                {/* `load='focus'`: the contact form sits at the foot of a long page, so an eager
                      challenge would run for every visitor who never reaches it. */}
                {turnstileSiteKey && <Turnstile siteKey={turnstileSiteKey} action={CONTACT_TURNSTILE_ACTION} size='normal' load='focus' />}
              </div>
            </Form>
            <div data-ref='contact-result' id='contact-result' class='mt-4'></div>
          </Card>
        </div>
      </div>
    </section>
  );
}
