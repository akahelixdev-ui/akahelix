import { CaretDown, MagnifyingGlass } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";

import rackLit from "@/assets/rack/wide-lit.webp";
import rackLitTall from "@/assets/rack/tall-lit.webp";
import { rackFilm, type RackState } from "@/components/scene/rack";
import { SceneCanvas } from "@/components/scene/SceneCanvas";
import { FadeUp } from "@/components/site/motion";
import { SectionHead } from "@/components/site/Section";
import { SmartLink } from "@/components/site/SmartLink";
import { fileNumbers, FILE_LIST, home, LINKS, MENU, AREAS, TESTS, type Test } from "@/content/site";
import { cn } from "@/lib/utils";

type State = Test["status"];

const STATES: State[] = ["ready", "drafting", "planned"];
const AREA_LIST = [["", "All"], ...Object.entries(AREAS)] as [string, string][];
/** A long list: without a search the page opens with the first tests only. */
const FIRST = 8;

const day = (d: string) =>
  new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${d}T00:00:00Z`));

const textOf = (t: Test) =>
  [t.name, t.aliases, t.group, t.asks, t.looks, t.method, t.platform, t.sample, t.permit]
    .join(" ")
    .toLowerCase();

export function filterTests(
  tests: Test[],
  { query, area, state }: { query: string; area: string; state: "" | State },
) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return tests.filter(
    (t) =>
      (!area || t.area === area) &&
      (!state || t.status === state) &&
      words.every((w) => textOf(t).includes(w)),
  );
}

const packages = new Set(TESTS.filter((t) => t.status === "ready").map((t) => t.pack)).size;
const counted = (text: string) => text.replace("{packages}", String(packages));

export function TestMenu() {
  const w = home.tests;
  const [area, setArea] = useState("");
  const [state, setState] = useState<"" | State>("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  const pick = (id: string) => {
    setAll(true);
    setOpen(id);
    requestAnimationFrame(() =>
      document.getElementById(`test-${id}`)?.scrollIntoView({ block: "center" }),
    );
  };

  // A link such as /#test-jak2 opens that test.
  useEffect(() => {
    const go = () => {
      const id = window.location.hash.match(/^#test-([a-z0-9-]+)$/)?.[1];
      if (!id) return;
      setAll(true);
      setQuery("");
      setArea("");
      setState("");
      setOpen(id);
      requestAnimationFrame(() =>
        document.getElementById(`test-${id}`)?.scrollIntoView({ block: "center" }),
      );
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);

  const shown = filterTests(TESTS, { query, area, state });
  const short = !all && !query.trim() && !area && !state && !open && shown.length > 12;
  const list = short ? shown.slice(0, FIRST) : shown;
  const groups = [...new Set(list.map((t) => t.group))];
  const clear = () => {
    setQuery("");
    setArea("");
    setState("");
  };

  return (
    <section id="tests" className="scroll-mt-16 bg-mist py-24 md:py-36" aria-labelledby="h-tests">
      <div className="container-x">
        <SectionHead n="01" title={w.title} id="h-tests" body={w.text} />

        <ul className="grid gap-px border border-border bg-border sm:grid-cols-2 xl:grid-cols-4">
          {w.facts.map((f) => (
            <li key={f.title} className="bg-paper p-5 md:p-6">
              <strong className="block text-[1.0625rem] font-medium leading-snug tracking-[-0.02em] text-blue">
                {counted(f.title ?? "")}
              </strong>{" "}
              <span className="mt-2 block text-[0.875rem] leading-relaxed text-muted-foreground">
                {counted(f.text)}
              </span>
            </li>
          ))}
        </ul>

        <div className="tests-desk mt-10">
          <TestPlate shown={shown} open={open} onPick={pick} />
          <div className="tests-search grid content-end gap-5 text-on-blue md:grid-cols-[minmax(0,1fr)_12rem]">
            <label className="block">
              <span className="label-mono mb-2 block text-on-blue-muted">
                Search by test, gene, disease
              </span>
              <span className="flex h-12 items-center gap-3 rounded-[4px] border border-on-blue/35 px-4 focus-within:border-on-blue focus-within:outline-2 focus-within:outline-on-blue">
                <MagnifyingGlass aria-hidden className="size-4 shrink-0" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  autoComplete="off"
                  className="h-full w-full min-w-0 bg-transparent text-base outline-none"
                />
              </span>
            </label>
            <label className="block">
              <span className="label-mono mb-2 block text-on-blue-muted">Show</span>
              <select
                value={state}
                onChange={(e) => setState(e.target.value as "" | State)}
                className="h-12 w-full rounded-[4px] border border-on-blue/35 bg-ink px-3 text-base text-on-blue focus-visible:outline-2 focus-visible:outline-on-blue"
              >
                <option value="">All tests</option>
                {STATES.map((s) => (
                  <option key={s} value={s}>
                    {MENU.states[s]}
                  </option>
                ))}
              </select>
            </label>
            <div
              className="flex flex-wrap items-center gap-2 md:col-span-2"
              role="group"
              aria-label="Area"
            >
              {AREA_LIST.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={area === key}
                  onClick={() => setArea(key)}
                  className={cn(
                    "min-h-11 rounded-full border px-5 text-[0.875rem] transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-blue",
                    area === key
                      ? "border-on-blue bg-on-blue text-ink"
                      : "border-on-blue/35 hover:border-on-blue",
                  )}
                >
                  {label}
                </button>
              ))}
              <p className="label-mono ml-auto text-on-blue-muted" role="status">
                {shown.length === 1 ? "1 test" : `${shown.length} tests`}
              </p>
            </div>
          </div>
        </div>

        {shown.length === 0 && (
          <p className="mt-8 text-[1.0625rem]">
            No test matches.{" "}
            <button
              type="button"
              onClick={clear}
              className="text-blue underline underline-offset-4"
            >
              Show all tests
            </button>{" "}
            or{" "}
            <SmartLink href={LINKS.contact} className="text-blue underline underline-offset-4">
              ask us about another one
            </SmartLink>
            .
          </p>
        )}

        {groups.map((g) => (
          <div key={g} className="grid-12 gap-y-4 border-b border-mist-deep py-8 md:py-10">
            <h3 className="col-span-12 text-[1.375rem] leading-tight md:col-span-3">{g}</h3>
            <div className="col-span-12 space-y-1.5 md:col-span-9">
              {list
                .filter((t) => t.group === g)
                .map((t) => (
                  <TestRow
                    key={t.id}
                    test={t}
                    open={open === t.id}
                    onToggle={(now) => {
                      if (now) setAll(true);
                      setOpen((o) => (now ? t.id : o === t.id ? null : o));
                    }}
                  />
                ))}
            </div>
          </div>
        ))}

        {short && (
          <button
            type="button"
            onClick={() => setAll(true)}
            className="mt-10 h-12 rounded-full bg-blue px-7 text-[0.9375rem] font-medium text-on-blue transition-colors hover:bg-blue-deep focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            Show all {shown.length} tests
          </button>
        )}

        <p className="mt-10 max-w-[80ch] text-[0.875rem] leading-relaxed text-muted-foreground">
          {w.note}
        </p>

        <FadeUp className="mt-12">
          <div className="chamfer bg-blue p-6 text-on-blue md:p-10">
            <h3 className="display-md">{w.packageTitle}</h3>
            <ul className="mt-8 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
              {w.package.map((p) => (
                <li
                  key={p}
                  className="border-t border-on-blue-line py-3.5 text-[0.9375rem] leading-snug"
                >
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </FadeUp>
      </div>
    </section>
  );
}

/** One vial for each test. The vials that fit the search glow; a click opens the test. */
function TestPlate({
  shown,
  open,
  onPick,
}: {
  shown: Test[];
  open: string | null;
  onPick: (id: string) => void;
}) {
  const [state] = useState<RackState>(() => ({ on: new Set(), open: null, vials: TESTS }));
  const tag = useRef<HTMLSpanElement>(null);
  const over = useRef<string | null>(null);
  useEffect(() => {
    state.on = new Set(shown.map((t) => t.id));
    state.open = open;
  });

  const photo = (
    <picture>
      <source media="(width < 30rem)" srcSet={rackLitTall} />
      <img src={rackLit} alt="" loading="lazy" decoding="async" />
    </picture>
  );
  return (
    <div
      aria-hidden
      className="tests-plate"
      onClick={() => {
        // a quick tap comes before the picture has told which vial it is
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (over.current && state.on.has(over.current)) onPick(over.current);
          }),
        );
      }}
    >
      <SceneCanvas
        className="absolute inset-0"
        fallback={photo}
        signal={`${shown.map((t) => t.id).join()} ${open}`}
        make={() =>
          rackFilm(state, (id, x, y) => {
            const el = tag.current;
            if (!el) return;
            el.style.transform = `translate(-50%, -100%) translate(${x}px, ${y - 34}px)`;
            if (over.current === id) return;
            over.current = id;
            el.dataset["on"] = id ? "true" : "false";
            if (id) el.textContent = TESTS.find((t) => t.id === id)?.name ?? "";
            el.parentElement?.classList.toggle("over", !!id && state.on.has(id));
          })
        }
      />
      <span ref={tag} className="tests-tag" />
    </div>
  );
}

function TestRow({
  test: t,
  open,
  onToggle,
}: {
  test: Test;
  open: boolean;
  onToggle: (now: boolean) => void;
}) {
  const files = fileNumbers(t.files);
  const written = t.status === "ready";
  const route = home.tests.routes.find((r) => r.name === t.route)?.text;
  const rows: [string, string][] = [
    ["Looks at", t.looks],
    ...(written ? ([["Does not find", t.limits]] as [string, string][]) : []),
    ["Usual sample", written ? `${t.sample}. ${t.container}` : t.sample],
    ...(written
      ? ([
          ["Not accepted", t.reject],
          ["Result", t.result],
        ] as [string, string][])
      : []),
    ["Platform", t.platform],
    ["How it is set up", `${t.route}. ${route}`],
    [
      "New York permit",
      `${t.permit}${t.consent ? ". New York asks for written consent; the form is in the package" : ""}`,
    ],
    ...(written ? ([["Accuracy check", t.pt]] as [string, string][]) : []),
    [
      "Our files",
      `${MENU.statesLong[t.status]}${
        files.length > 0
          ? ` ${files.length} documents: ${files
              .map((n) => (FILE_LIST[n] ?? "").replace(/^(?!NYSDOH)[A-Z]/, (c) => c.toLowerCase()))
              .join("; ")}.`
          : ""
      }`,
    ],
    ...(written
      ? ([["Last checked", `${day(t.checked)}, against the package and the rules`]] as [
          string,
          string,
        ][])
      : []),
  ];

  return (
    <details
      id={`test-${t.id}`}
      open={open}
      onToggle={(e) => onToggle(e.currentTarget.open)}
      className="group/test scroll-mt-24 rounded-[4px] bg-paper open:shadow-[var(--shadow-panel)]"
    >
      <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded-[4px] p-4 transition-colors hover:bg-blue-soft focus-visible:outline-2 focus-visible:outline-ring md:grid-cols-[minmax(0,1fr)_13rem_6.5rem_1rem] md:px-6 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <strong className="block text-[1.0625rem] font-medium leading-snug tracking-[-0.02em]">
            {t.name}
          </strong>
          <span className="mt-1 block text-[0.875rem] leading-snug text-muted-foreground">
            {t.asks}
          </span>
        </span>
        <span className="order-3 col-span-2 text-[0.8125rem] leading-snug text-muted-foreground md:order-none md:col-span-1">
          {t.method}
        </span>
        <span
          className={cn(
            "label-mono order-4 col-span-2 w-fit rounded-[3px] px-2 py-1 md:order-none md:col-span-1",
            written ? "bg-blue-soft text-blue-deep" : "bg-mist-deep text-ink",
          )}
        >
          {MENU.states[t.status]}
        </span>
        <CaretDown
          aria-hidden
          className="order-2 size-4 text-blue transition-transform duration-300 group-open/test:rotate-180 md:order-none"
        />
      </summary>
      <div className="border-t border-border px-4 pb-6 pt-2 md:px-6">
        <dl>
          {rows.map(([k, v]) => (
            <div
              key={k}
              className="grid gap-x-6 gap-y-1 border-b border-border py-3 sm:grid-cols-[9.5rem_minmax(0,1fr)]"
            >
              <dt className="text-[0.8125rem] leading-relaxed text-muted-foreground">{k}</dt>
              <dd className="text-[0.9375rem] leading-relaxed">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-5 flex flex-wrap gap-x-7 gap-y-2 text-[0.875rem] font-medium text-blue">
          <a href={`#test-${t.id}`} className="underline underline-offset-4">
            Link to this test
          </a>
          <SmartLink href={LINKS.contact} className="underline underline-offset-4">
            Ask about this test
          </SmartLink>
        </p>
      </div>
    </details>
  );
}
