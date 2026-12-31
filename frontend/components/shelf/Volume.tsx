import type { ButtonHTMLAttributes, Ref } from "react";
import { KIND_WORDS, plainTitle, spineTitle, type Kind } from "@/lib/shelf";
import { SPINES } from "@/lib/examples";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  name: string;
  citation: string;
  kind: Kind;
  textClass?: string;
  ref?: Ref<HTMLButtonElement>;
};

export function Volume({ name, citation, kind, textClass = "text-[14.5px]", className = "", ...rest }: Props) {
  const spine = SPINES[citation] ?? spineTitle(name);
  const onSpine = spine.replace(/\s+/g, " ");
  const title = plainTitle(name);
  return (
    <button
      type="button"
      aria-label={`${title.includes(onSpine) ? title : `${onSpine}: ${title}`}, ${citation}. ${KIND_WORDS[kind]}.`}
      className={`volume volume-lifts k${kind} ${className}`}
      {...rest}
    >
      <span className={textClass}>{spine}</span>
    </button>
  );
}
