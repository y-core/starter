/** @jsxRuntime automatic */
/** @jsxImportSource @y-core/forge/render/jsx */

import type { FC } from "@y-core/forge/render/jsx";
import { Button, deriveFieldId, Form, Input, Label } from "@y-core/forge/ui/core";

import { SHOWCASE_OUTSIDE_FORM } from "../model/paths";

/** Its own module, since `ui/controls` shadows `Input`. */
export const NativeFormDemo: FC = () => (
  <Form action='#' method='post' class='max-w-xs space-y-2'>
    <Label for={deriveFieldId("native-name")}>Display name</Label>
    <Input type='text' name='native-name' field={{ name: "native-name" }} />
    <Button type='submit' size='sm'>
      Save
    </Button>
  </Form>
);

/** Posts off-site, so it carries no CSRF token. */
export const OutsideFormDemo: FC = () => (
  <Form action={SHOWCASE_OUTSIDE_FORM.action} method='post' class='max-w-xs space-y-2'>
    <Label for={deriveFieldId("outside-name")}>Display name</Label>
    <Input type='text' name='outside-name' field={{ name: "outside-name" }} />
    <Button type='submit' size='sm'>
      Send off-site
    </Button>
  </Form>
);
