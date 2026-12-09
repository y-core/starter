/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import { CoreIcon } from "@assets";
import {
  createDependentSelectAttrs,
  createInlineValidationAttrs,
  createLiveSearchAttrs,
  createPaginatedTableLinkAttrs,
} from "@y-core/forge/render/htmx";
import type { FC } from "@y-core/forge/render/jsx";
import { APPEARANCES, TONES } from "@y-core/forge/ui/contracts";
import { Button, FormField, Input, Select } from "@y-core/forge/ui/core";
import { FlashOob } from "@y-core/forge/ui/server";
import type { FlashType } from "@y-core/forge/ui/server";

import { SEARCH_TERM_MAX, showcaseCategoryItems, showcaseSearch, showcaseTablePage } from "../model/fragments";
import { SHOWCASE_PATHS } from "../model/paths";
import type { DependentData, PaginateData, PreviewData, SearchData, ToastData, ValidateData } from "../model/types";
import { CatalogNote, CatalogPanel } from "./catalog";

/** @public */ export const SHOW_SEARCH_ID = "show-search-results";
/** @public */ export const SHOW_VALIDATE_ID = "show-validate-field";
/** @public */ export const SHOW_PAGINATE_ID = "show-paginate-table";
/** @public */ export const SHOW_DEPENDENT_ID = "show-dependent-select";
/** @public */ export const SHOW_PREVIEW_ID = "show-preview-button";

/** Live button preview from tone + appearance + size query params. @public */
export const PreviewFragment: FC<{ data: PreviewData }> = ({ data }) => (
  <div id={SHOW_PREVIEW_ID} class='flex items-center justify-center rounded-box border border-border bg-muted p-8'>
    <Button tone={data.tone} appearance={data.appearance} size={data.size}>
      Preview
    </Button>
  </div>
);

/** Inline email validation field fragment. @public */
export const ValidateFragment: FC<{ data: ValidateData }> = ({ data }) => {
  const isValid = data.valid;
  const showError = data.email.length > 0 && !isValid;
  return (
    <FormField id={SHOW_VALIDATE_ID} invalid={showError}>
      <FormField.Label name='email'>Email</FormField.Label>
      {/* On the control: htmx sends the triggering element's own value on a GET, and `closest form` finds nothing here. */}
      <Input
        type='email'
        name='email'
        placeholder='you@example.com'
        value={data.email}
        field={{ name: "email", error: showError ? "Please enter a valid email address." : "", description: isValid }}
        {...createInlineValidationAttrs({ get: SHOWCASE_PATHS.api.validate, target: `#${SHOW_VALIDATE_ID}`, trigger: "change delay:200ms, blur" })}
      />
      {showError ? (
        <FormField.Error name='email'>
          <CoreIcon name='close' aria-hidden='true' />
          Please enter a valid email address.
        </FormField.Error>
      ) : null}
      {isValid ? (
        <FormField.Description name='email' class='text-success-text'>
          Looks good!
        </FormField.Description>
      ) : null}
    </FormField>
  );
};

/** Filtered component search results list. @public */
export const SearchFragment: FC<{ data: SearchData }> = ({ data }) => (
  <ul id={SHOW_SEARCH_ID} class='grid grid-cols-2 gap-2 sm:grid-cols-3'>
    {data.results.length === 0 ? (
      <li class='col-span-3 py-4 text-center text-sm text-muted-foreground'>No components match.</li>
    ) : (
      data.results.map((name) => (
        <li key={name} class='rounded-lg border border-border bg-card px-3 py-2 text-sm text-card-foreground'>
          {name}
        </li>
      ))
    )}
  </ul>
);

/** Paginated table fragment with next/prev links. @public */
export const PaginateFragment: FC<{ data: PaginateData }> = ({ data }) => {
  const paginateAttrs = (p: number) => createPaginatedTableLinkAttrs({ get: SHOWCASE_PATHS.api.paginate, target: `#${SHOW_PAGINATE_ID}`, page: p });

  return (
    <div id={SHOW_PAGINATE_ID}>
      <table class='w-full border-collapse text-sm'>
        <thead>
          <tr class='border-b border-border text-start text-xs font-semibold tracking-wide text-muted-foreground uppercase'>
            <th class='py-2 ps-4 pe-4'>#</th>
            <th class='py-2 pe-4'>Component</th>
            <th class='py-2 pe-4'>Category</th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row) => (
            <tr key={row.id} class='border-b border-border hover:bg-accent'>
              <td class='py-2 ps-4 pe-4 font-mono text-xs text-muted-foreground'>{row.id}</td>
              <td class='py-2 pe-4 font-medium text-foreground'>{row.name}</td>
              <td class='py-2 pe-4 text-muted-foreground'>{row.category}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div class='flex items-center justify-between border-t border-border px-4 py-3'>
        <span class='text-xs text-muted-foreground'>
          Page {data.page} of {data.pages}
        </span>
        <div class='flex gap-2'>
          {data.previous === null ? null : (
            <Button tone='neutral' appearance='outline' size='sm' {...paginateAttrs(data.previous)}>
              Previous
            </Button>
          )}
          {data.next === null ? null : (
            <Button tone='neutral' appearance='outline' size='sm' {...paginateAttrs(data.next)}>
              Next
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

/** Repopulated select fragment for the chosen category. @public */
export const DependentFragment: FC<{ data: DependentData }> = ({ data }) => (
  <FormField id={SHOW_DEPENDENT_ID} class='gap-1.5'>
    <FormField.Label for='dependent-item'>Item</FormField.Label>
    <Select id='dependent-item' name='item' icon={CoreIcon}>
      {data.items.map((item) => (
        <Select.Option key={item} value={item.toLowerCase()}>
          {item}
        </Select.Option>
      ))}
    </Select>
  </FormField>
);

/** OOB flash toast fragment. @public */
export const ToastFragment: FC<{ data: ToastData }> = ({ data }) => {
  const { type } = data;
  const messages: { type: FlashType; text: string; title: string }[] = [
    { type, title: type.charAt(0).toUpperCase() + type.slice(1), text: `This is a ${type} toast notification.` },
  ];
  return <FlashOob messages={messages} />;
};

/** Preview demo: choose tone, appearance and size, see a live Button. @public */
export const PreviewSection: FC = () => (
  <CatalogPanel id='demo-preview' title='Live Preview' description='Choose tone, appearance and size — the button updates live via HTMX GET.'>
    <form
      class='flex flex-wrap items-end gap-3'
      hx-get={SHOWCASE_PATHS.api.preview}
      hx-target={`#${SHOW_PREVIEW_ID}`}
      hx-swap='outerHTML'
      hx-trigger='change'>
      <FormField class='w-auto gap-1.5'>
        <FormField.Label for='preview-tone'>Tone</FormField.Label>
        <Select id='preview-tone' name='tone' icon={CoreIcon}>
          {TONES.map((tone) => (
            <Select.Option key={tone} value={tone} {...(tone === "primary" ? { selected: true } : {})}>
              {tone}
            </Select.Option>
          ))}
        </Select>
      </FormField>
      <FormField class='w-auto gap-1.5'>
        <FormField.Label for='preview-appearance'>Appearance</FormField.Label>
        <Select id='preview-appearance' name='appearance' icon={CoreIcon}>
          {APPEARANCES.map((appearance) => (
            <Select.Option key={appearance} value={appearance}>
              {appearance}
            </Select.Option>
          ))}
        </Select>
      </FormField>
      <FormField class='w-auto gap-1.5'>
        <FormField.Label for='preview-size'>Size</FormField.Label>
        <Select id='preview-size' name='size' icon={CoreIcon}>
          <Select.Option value='sm'>sm</Select.Option>
          <Select.Option value='md' selected>
            md
          </Select.Option>
          <Select.Option value='lg'>lg</Select.Option>
        </Select>
      </FormField>
    </form>
    <PreviewFragment data={{ tone: "primary", appearance: "solid", size: "md" }} />
  </CatalogPanel>
);

/** Validate demo: inline email validation. @public */
export const ValidateSection: FC = () => (
  <CatalogPanel
    id='demo-validate'
    title='Inline Validation'
    description='Type an email — validation runs on blur via HTMX GET, swapping only the field.'>
    <div class='max-w-sm'>
      <ValidateFragment data={{ email: "", valid: false }} />
    </div>
    <CatalogNote>
      Uses <code>createInlineValidationAttrs()</code> from <code>@y-core/forge/render/htmx</code>.
    </CatalogNote>
  </CatalogPanel>
);

/** Search demo: live-filtered component list. @public */
export const SearchSection: FC = () => (
  <CatalogPanel id='demo-search' title='Live Search' description='Filter components by name — results update as you type via HTMX GET.'>
    <div class='space-y-4'>
      <FormField class='max-w-sm gap-1.5'>
        <FormField.Label name='q'>Search components</FormField.Label>
        <Input
          type='search'
          placeholder='Search components…'
          maxlength={SEARCH_TERM_MAX}
          field={{ name: "q" }}
          {...createLiveSearchAttrs({ get: SHOWCASE_PATHS.api.search, target: `#${SHOW_SEARCH_ID}` })}
        />
      </FormField>
      <SearchFragment data={showcaseSearch("")} />
    </div>
    <CatalogNote>
      Uses <code>createLiveSearchAttrs()</code> with 300 ms debounce.
    </CatalogNote>
  </CatalogPanel>
);

/** Paginate demo: table with next/prev navigation. @public */
export const PaginateSection: FC = () => (
  <CatalogPanel id='demo-paginate' title='Paginated Table' description='Navigate pages — the table body swaps via HTMX GET.'>
    <div class='overflow-x-auto rounded-xl border border-border'>
      <PaginateFragment data={showcaseTablePage(1)} />
    </div>
    <CatalogNote>
      Uses <code>createPaginatedTableLinkAttrs()</code> helper on each page button.
    </CatalogNote>
  </CatalogPanel>
);

/** Dependent select demo: category drives items. @public */
export const DependentSection: FC = () => (
  <CatalogPanel id='demo-dependent' title='Dependent Select' description='Choose a food category — the items select repopulates via HTMX GET.'>
    <div class='flex max-w-sm flex-wrap gap-6'>
      <FormField class='min-w-32 flex-1 gap-1.5'>
        <FormField.Label for='dependent-category'>Category</FormField.Label>
        <Select
          id='dependent-category'
          name='category'
          icon={CoreIcon}
          {...createDependentSelectAttrs({ get: SHOWCASE_PATHS.api.dependent, target: `#${SHOW_DEPENDENT_ID}` })}>
          <Select.Option value='fruit'>Fruit</Select.Option>
          <Select.Option value='vegetable'>Vegetable</Select.Option>
          <Select.Option value='grain'>Grain</Select.Option>
        </Select>
      </FormField>
      <div class='min-w-32 flex-1'>
        <DependentFragment data={showcaseCategoryItems("fruit")} />
      </div>
    </div>
    <CatalogNote>
      Uses <code>createDependentSelectAttrs()</code> helper.
    </CatalogNote>
  </CatalogPanel>
);

/** Toast demo: trigger OOB flash toasts. @public */
export const ToastSection: FC = () => (
  <CatalogPanel id='demo-toast' title='Flash Toast (OOB)' description='Click a type — a toast is injected OOB into #flash-container via HTMX GET.'>
    <div class='flex flex-wrap gap-3'>
      {(["success", "info", "warning", "error"] as const).map((type) => (
        <Button key={type} tone='neutral' appearance='outline' size='sm' hx-get={`${SHOWCASE_PATHS.api.toast}?type=${type}`} hx-swap='none'>
          {type}
        </Button>
      ))}
    </div>
    <CatalogNote>
      Uses <code>FlashOob</code> with <code>hx-swap-oob</code> targeting <code>#flash-container</code>.
    </CatalogNote>
  </CatalogPanel>
);
