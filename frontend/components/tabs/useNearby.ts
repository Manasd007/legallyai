import { useEffect, useRef, useState } from "react";
import { postJson } from "@/components/api";

const PAUSE = 450;
const TRIES = 3;
const NONE: string[] = [];

export type Nearby = { citations: string[]; state: "waiting" | "looking" | "found" | "nothing" | "off" };

export function useNearby(text: string): Nearby {
  const [nearby, setNearby] = useState<Nearby>({ citations: NONE, state: "waiting" });
  const failures = useRef(0);
  const searching = useRef(false);
  const wanted = useRef("");
  const words = text.trim();
  const enough = words.split(/\s+/).length > 2;

  useEffect(() => {
    wanted.current = enough ? words : "";
    if (!enough) {
      setNearby({ citations: NONE, state: "waiting" });
      return;
    }

    async function search() {
      if (searching.current) return;
      searching.current = true;
      while (wanted.current && failures.current < TRIES) {
        const question: string = wanted.current;
        setNearby((was) => ({ ...was, state: "looking" }));
        let next: Nearby;
        try {
          const { citations } = await postJson<{ citations: string[] }>("/api/nearby", { question });
          failures.current = 0;
          next = { citations, state: citations.length ? "found" : "nothing" };
        } catch {
          failures.current += 1;
          next = { citations: NONE, state: "off" };
        }
        if (wanted.current === question) {
          setNearby(next);
          break;
        }
      }
      searching.current = false;
    }

    const timer = setTimeout(search, PAUSE);
    return () => clearTimeout(timer);
  }, [words, enough]);

  useEffect(
    () => () => {
      wanted.current = "";
    },
    [],
  );

  return nearby;
}
