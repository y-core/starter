/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */
import { createFragmentResponse } from "@y-core/forge/http";
import { createHxHeaders, readHxTarget, readHxRequest } from "@y-core/forge/render/htmx";
import { renderToString } from "@y-core/forge/render/jsx";
import { v } from "@y-core/forge/validation";

import { definePage } from "../../app/handlers";
import {
  DependentQuerySchema,
  DialogQuerySchema,
  FeedQuerySchema,
  HeadersQuerySchema,
  OobQuerySchema,
  PaginateQuerySchema,
  PreviewQuerySchema,
  SearchQuerySchema,
  ShowcaseEmailSchema,
  ShowcaseSignupSchema,
  showcaseCategoryItems,
  showcaseFeedPage,
  showcaseSearch,
  showcaseTablePage,
  ToastQuerySchema,
  ValidateFormQuerySchema,
  ValidateQuerySchema,
} from "../model/fragments";
import { SHOWCASE_PATHS } from "../model/paths";
import { HTMX_DIALOG_COPY } from "../model/showcase.content";
import { showcaseRouteMap } from "../routes";
import { DialogBodyFragment, FeedFragment, HeadersFragment, OobFragment, SHOW_HEADERS_EVENT, ValidateFormFragment } from "../views/htmx-demos";
import { DependentFragment, PaginateFragment, PreviewFragment, SearchFragment, ToastFragment, ValidateFragment } from "../views/sections";

/** Renders the button preview for the tone, appearance and size in the query string. */
export const previewController = definePage(showcaseRouteMap.api.preview, {
  query: PreviewQuerySchema,
  loader: (_c, _config, query) => query,
  view: async (_c, _config, state) => createFragmentResponse(await renderToString(<PreviewFragment data={state.data} />)),
});

/** Renders the email field, validated against the address in the query string. */
export const validateController = definePage(showcaseRouteMap.api.validate, {
  query: ValidateQuerySchema,
  loader: (_c, _config, query) => ({ email: query.email, valid: v.is(ShowcaseEmailSchema, query.email) }),
  view: async (_c, _config, state) => createFragmentResponse(await renderToString(<ValidateFragment data={state.data} />)),
});

/** Renders the components matching the search term in the query string. */
export const searchController = definePage(showcaseRouteMap.api.search, {
  query: SearchQuerySchema,
  loader: (_c, _config, query) => showcaseSearch(query.q),
  view: async (_c, _config, state) => createFragmentResponse(await renderToString(<SearchFragment data={state.data} />)),
});

/** Renders the table page in the query string. */
export const paginateController = definePage(showcaseRouteMap.api.paginate, {
  query: PaginateQuerySchema,
  loader: (_c, _config, query) => showcaseTablePage(query.page),
  view: async (_c, _config, state) => createFragmentResponse(await renderToString(<PaginateFragment data={state.data} />)),
});

/** Renders the item select for the category in the query string. */
export const dependentController = definePage(showcaseRouteMap.api.dependent, {
  query: DependentQuerySchema,
  loader: (_c, _config, query) => showcaseCategoryItems(query.category),
  view: async (_c, _config, state) => createFragmentResponse(await renderToString(<DependentFragment data={state.data} />)),
});

/** Renders an out-of-band toast of the variant in the query string. */
export const toastController = definePage(showcaseRouteMap.api.toast, {
  query: ToastQuerySchema,
  loader: (_c, _config, query) => query,
  view: async (_c, _config, state) => createFragmentResponse(await renderToString(<ToastFragment data={state.data} />)),
});

/** Renders one page of the infinite list. */
export const feedController = definePage(showcaseRouteMap.api.feed, {
  query: FeedQuerySchema,
  loader: (_c, _config, query) => showcaseFeedPage(query.page),
  view: async (_c, _config, state) => createFragmentResponse(await renderToString(<FeedFragment data={state.data} />)),
});

/** Renders the async dialog's body for the topic in the query string. */
export const dialogController = definePage(showcaseRouteMap.api.dialog, {
  query: DialogQuerySchema,
  loader: (_c, _config, query) => ({ topic: query.topic, ...HTMX_DIALOG_COPY[query.topic] }),
  view: async (_c, _config, state) => createFragmentResponse(await renderToString(<DialogBodyFragment data={state.data} />)),
});

/** Renders the out-of-band log row and badge for the item in the query string. */
export const oobController = definePage(showcaseRouteMap.api.oob, {
  query: OobQuerySchema,
  loader: (_c, _config, query) => query,
  view: async (_c, _config, state) => createFragmentResponse(await renderToString(<OobFragment data={state.data} />)),
});

/** Renders the validation-errors form's result, answering 422 when a field fails. */
export const validateFormController = definePage(showcaseRouteMap.api.validateForm, {
  query: ValidateFormQuerySchema,
  loader: (_c, _config, query) => {
    const parsed = v.safeParse(ShowcaseSignupSchema, query);
    return { errors: parsed.success ? [] : parsed.issues.map((issue) => issue.message) };
  },
  view: async (_c, _config, state) =>
    createFragmentResponse(await renderToString(<ValidateFormFragment data={state.data} />), state.data.errors.length > 0 ? 422 : 200),
});

/** Echoes the request's `HX-*` headers, answering with the step's pushed URL and the demo's trigger event. */
export const headersController = definePage(showcaseRouteMap.api.headers, {
  query: HeadersQuerySchema,
  loader: (c, _config, query) => ({ step: query.step, hx: readHxRequest(c), target: readHxTarget(c) }),
  view: async (_c, _config, state) =>
    createFragmentResponse(
      await renderToString(<HeadersFragment data={state.data} />),
      200,
      createHxHeaders({ pushUrl: `${SHOWCASE_PATHS.htmx}?step=${state.data.step}`, trigger: SHOW_HEADERS_EVENT }),
    ),
});
