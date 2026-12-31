import { render, type ComponentChild } from "preact";
import { invariant } from "@/lib/invariant";
import "@fontsource/dela-gothic-one/latin-400.css";
import "@fontsource/m-plus-rounded-1c/latin-500.css";
import "@fontsource/m-plus-rounded-1c/latin-800.css";
import "@/src/globals.css";

export const mount = (page: ComponentChild): void => {
  const root = document.getElementById("root");
  invariant(root !== null, "The page has no root element");
  render(page, root);
};
