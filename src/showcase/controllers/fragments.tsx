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

export const previewController = definePage(showcaseRouteMap.api.preview, {
  query: PreviewQuerySchema,
  loader: (_c, _config, query) => query,
  view: async (_c, _config, state) => createFragmentResponse(await renderToString(<PreviewFragment data={state.data} />)),
});

export const validateController = definePage(showcaseRouteMap.api.validate, {
  query: ValidateQuerySchema,
  loader: (_c, _config, query) => ({ email: query.email, valid: v.is(ShowcaseEmailSchema, query.email) }),
  view: async (_c, _config, state) => createFragmentResponse(await renderToString(<ValidateFragment data={state.data} />)),
});

export const searchController = definePage(showcaseRouteMap.api.search, {
  query: SearchQuerySchema,
  loader: (_c, _config, query) => showcaseSearch(query.q),
  view: async (_c, _config, state) => createFragmentResponse(await renderToString(<SearchFragment data={state.data} />)),
});

export const paginateController = definePage(showcaseRouteMap.api.paginate, {
  query: PaginateQuerySchema,
  loader: (_c, _config, query) => showcaseTablePage(query.page),
  view: async (_c, _config, state) => createFragmentResponse(await renderToString(<PaginateFragment data={state.data} />)),
});

export const dependentController = definePage(showcaseRouteMap.api.dependent, {
  query: DependentQuerySchema,
  loader: (_c, _config, query) => showcaseCategoryItems(query.category),
  view: async (_c, _config, state) => createFragmentResponse(await renderToString(<DependentFragment data={state.data} />)),
});

export const toastController = definePage(showcaseRouteMap.api.toast, {
  query: ToastQuerySchema,
  loader: (_c, _config, query) => query,
  view: async (_c, _config, state) => createFragmentResponse(await renderToString(<ToastFragment data={state.data} />)),
});

export const feedController = definePage(showcaseRouteMap.api.feed, {
  query: FeedQuerySchema,
  loader: (_c, _config, query) => showcaseFeedPage(query.page),
  view: async (_c, _config, state) => createFragmentResponse(await renderToString(<FeedFragment data={state.data} />)),
});

export const dialogController = definePage(showcaseRouteMap.api.dialog, {
  query: DialogQuerySchema,
  loader: (_c, _config, query) => ({ topic: query.topic, ...HTMX_DIALOG_COPY[query.topic] }),
  view: async (_c, _config, state) => createFragmentResponse(await renderToString(<DialogBodyFragment data={state.data} />)),
});

export const oobController = definePage(showcaseRouteMap.api.oob, {
  query: OobQuerySchema,
  loader: (_c, _config, query) => query,
  view: async (_c, _config, state) => createFragmentResponse(await renderToString(<OobFragment data={state.data} />)),
});

export const validateFormController = definePage(showcaseRouteMap.api.validateForm, {
  query: ValidateFormQuerySchema,
  loader: (_c, _config, query) => {
    const parsed = v.safeParse(ShowcaseSignupSchema, query);
    return { errors: parsed.success ? [] : parsed.issues.map((issue) => issue.message) };
  },
  view: async (_c, _config, state) =>
    createFragmentResponse(await renderToString(<ValidateFormFragment data={state.data} />), state.data.errors.length > 0 ? 422 : 200),
});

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
